import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile, rm } from 'node:fs/promises';
import { PrismaService } from '@/prisma/prisma.service';
import { FaceBlurService } from '@/modules/upload/face-blur.service';
import { UploadService } from '@/modules/upload/upload.service';
import { SubmissionAiService } from './submission-ai.service';

export interface VideoJob {
  submissionId: string;
  /** Archivo temporal subido por el docente (se borra al terminar). */
  filePath: string;
  ext: string;
  mimetype: string;
}

/**
 * Procesa en segundo plano los videos subidos por el docente:
 * difuminado de caras → Supabase Storage → evaluación con IA.
 *
 * Cola en memoria con concurrencia limitada (deface consume mucha CPU).
 * Si el servidor se reinicia, las entregas pendientes se marcan como fallidas
 * y el docente puede eliminarlas y volver a subirlas.
 */
@Injectable()
export class SubmissionProcessorService implements OnModuleInit {
  private readonly logger = new Logger(SubmissionProcessorService.name);
  private readonly queue: VideoJob[] = [];
  private running = 0;
  private readonly concurrency: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly faceBlur: FaceBlurService,
    private readonly upload: UploadService,
    private readonly ai: SubmissionAiService,
    config: ConfigService,
  ) {
    const value = Number(config.get<string>('VIDEO_PROCESSING_CONCURRENCY', '1'));
    this.concurrency = Number.isInteger(value) && value > 0 ? value : 1;
  }

  async onModuleInit() {
    const { count } = await this.prisma.submission.updateMany({
      where: { status: 'processing', state: 1 },
      data: {
        status: 'failed',
        processingError: 'Procesamiento interrumpido por reinicio del servidor. Elimina la entrega y vuelve a subir el video.',
      },
    });
    if (count > 0) this.logger.warn(`${count} entrega(s) interrumpidas marcadas como fallidas`);
  }

  enqueue(jobs: VideoJob[]) {
    this.queue.push(...jobs);
    this.drain();
  }

  private drain() {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.running++;
      this.process(job).finally(() => {
        this.running--;
        this.drain();
      });
    }
  }

  private async process(job: VideoJob) {
    const { submissionId } = job;
    try {
      // La entrega pudo eliminarse mientras esperaba en la cola
      const pending = await this.prisma.submission.findFirst({
        where: { id: submissionId, state: 1, status: 'processing' },
        select: { id: true },
      });
      if (!pending) return;

      let body: Buffer;
      let ext = job.ext;
      let contentType = job.mimetype;
      if (this.faceBlur.enabled) {
        // El video original nunca se almacena: solo la versión anonimizada
        body = await this.faceBlur.anonymizeFile(job.filePath);
        ext = 'mp4';
        contentType = 'video/mp4';
      } else {
        body = await readFile(job.filePath);
      }

      const videoUrl = await this.upload.storeVideo(body, ext, contentType);
      await this.prisma.submission.update({
        where: { id: submissionId },
        data: { videoUrl, status: 'ready', processingError: null },
      });
    } catch (err) {
      this.logger.error(`Video processing failed for submission ${submissionId}`, err as Error);
      await this.prisma.submission
        .update({
          where: { id: submissionId },
          data: {
            status: 'failed',
            processingError: 'No se pudo procesar el video. Elimina la entrega y vuelve a subirlo.',
          },
        })
        .catch(() => undefined);
      return;
    } finally {
      await rm(job.filePath, { force: true });
    }

    // La evaluación con IA puede fallar sin invalidar la entrega: se reintenta con retry-ai
    await this.ai
      .runAiEvaluation(submissionId)
      .catch((err) => this.logger.error(`AI evaluation failed for submission ${submissionId}`, err));
  }
}
