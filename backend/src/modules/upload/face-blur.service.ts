import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Detecta y difumina las caras de un video usando `deface`
 * (https://github.com/ORB-HD/deface) antes de almacenarlo o enviarlo a la IA.
 */
@Injectable()
export class FaceBlurService {
  private readonly logger = new Logger(FaceBlurService.name);

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.config.get<string>('FACE_BLUR_ENABLED', 'true') !== 'false';
  }

  /** Difumina las caras del video en `inputPath` y devuelve el MP4 resultante. */
  async anonymizeFile(inputPath: string): Promise<Buffer> {
    const output = join(tmpdir(), `deface-out-${randomUUID()}.mp4`);
    try {
      await this.runDeface(inputPath, output);
      return await readFile(output);
    } finally {
      await rm(output, { force: true });
    }
  }

  private runDeface(input: string, output: string): Promise<void> {
    const bin = this.config.get<string>('DEFACE_BIN', 'deface');
    const thresh = this.config.get<string>('FACE_BLUR_THRESHOLD', '0.2');
    const args = [
      input,
      '-o',
      output,
      '--replacewith',
      'blur',
      '--thresh',
      thresh,
      '--keep-audio',
    ];

    return new Promise((resolve, reject) => {
      const fail = (msg: string) => {
        this.logger.error(msg);
        reject(
          new InternalServerErrorException(
            'No se pudo procesar el video para proteger la privacidad',
          ),
        );
      };

      const proc = spawn(bin, args, { timeout: TIMEOUT_MS });
      let stderr = '';
      proc.stderr.on('data', (d) => {
        stderr = (stderr + d.toString()).slice(-2000);
      });
      proc.on('error', (err) => fail(`deface no pudo ejecutarse: ${err.message}`));
      proc.on('close', (code, signal) => {
        if (code === 0) return resolve();
        fail(`deface terminó con código ${code ?? signal}: ${stderr}`);
      });
    });
  }
}
