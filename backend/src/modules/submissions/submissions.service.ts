import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { rm } from 'node:fs/promises';
import { extname } from 'node:path';
import { PrismaService } from '@/prisma/prisma.service';
import { publicUserSelect } from '@/common/prisma/public-user.select';
import { ReviewSubmissionDto } from './dto/review-submission.dto';
import {
  BulkUploadAssignmentsDto,
  MAX_VIDEOS_PER_BATCH,
} from './dto/bulk-upload.dto';
import { SubmissionAiService } from './submission-ai.service';
import { SubmissionProcessorService } from './submission-processor.service';
import { renderEvaluationReport } from './evaluation-report.pdf';

type AuthUser = { id: string; role: string };

const taggedStudentsInclude = {
  students: {
    include: { student: { select: publicUserSelect } },
    orderBy: [{ student: { lastname: 'asc' } }, { student: { name: 'asc' } }],
  },
} satisfies Prisma.SubmissionInclude;

@Injectable()
export class SubmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: SubmissionAiService,
    private readonly processor: SubmissionProcessorService,
  ) {}

  /**
   * El docente sube hasta 15 videos de una tarea; cada video se etiqueta con los
   * estudiantes que aparecen en él. Se valida todo antes de crear nada y el
   * procesamiento (difuminado + almacenamiento + IA) sigue en segundo plano.
   */
  async bulkCreate(
    homeworkId: string,
    files: Express.Multer.File[],
    rawAssignments: string | undefined,
    teacherId: string,
  ) {
    try {
      const assignments = await this.parseAssignments(rawAssignments);
      const homework = await this.findOwnedHomework(homeworkId, teacherId);

      if (files.length === 0) throw new BadRequestException('Debes subir al menos un video');
      if (files.length > MAX_VIDEOS_PER_BATCH)
        throw new BadRequestException(`Máximo ${MAX_VIDEOS_PER_BATCH} videos por tanda`);
      if (files.length !== assignments.length)
        throw new BadRequestException('Cada video debe tener su lista de estudiantes');

      await this.validateTags(homework, assignments.map((a) => a.studentIds));
      await this.validateVideoCodes(homework.id, assignments.map((a) => a.videoCode));

      const submissions = await this.prisma
        .$transaction((tx) =>
          Promise.all(
            assignments.map((a) =>
              tx.submission.create({
                data: {
                  homeworkId,
                  status: 'processing',
                  videoCode: a.videoCode ?? null,
                  videoDurationSeconds:
                    a.durationSeconds == null ? null : Math.round(a.durationSeconds),
                  createdUser: teacherId,
                  students: {
                    create: a.studentIds.map((studentId) => ({ studentId, homeworkId })),
                  },
                },
                include: taggedStudentsInclude,
              }),
            ),
          ),
        )
        .catch((err) => {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
            throw new ConflictException('Uno o más estudiantes ya tienen una entrega en esta tarea');
          throw err;
        });

      this.processor.enqueue(
        submissions.map((submission, i) => ({
          submissionId: submission.id,
          filePath: files[i].path,
          ext: extname(files[i].originalname).slice(1).toLowerCase() || 'mp4',
          mimetype: files[i].mimetype,
        })),
      );

      return {
        message: `${submissions.length} video(s) recibidos; se están procesando`,
        data: submissions,
      };
    } catch (err) {
      // Nada se encoló: borrar los archivos temporales
      await Promise.all(files.map((f) => rm(f.path, { force: true })));
      throw err;
    }
  }

  private async parseAssignments(raw: string | undefined) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw ?? '');
    } catch {
      throw new BadRequestException('El campo assignments debe ser un JSON válido');
    }
    const dto = plainToInstance(BulkUploadAssignmentsDto, { assignments: parsed });
    const errors = await validate(dto);
    if (errors.length > 0)
      throw new BadRequestException('Cada video debe tener al menos un estudiante válido');
    return dto.assignments;
  }

  private async findOwnedHomework(homeworkId: string, teacherId: string) {
    const homework = await this.prisma.homework.findFirst({
      where: { id: homeworkId, state: 1 },
      include: { course: true },
    });
    if (!homework) throw new NotFoundException('Homework not found');
    if (homework.course.teacherId !== teacherId) throw new ForbiddenException();
    return homework;
  }

  /** Verifica matrícula y la regla "un estudiante, una entrega por tarea". */
  private async validateTags(
    homework: { id: string; courseId: string },
    tags: string[][],
  ) {
    const errors: string[] = [];
    const seen = new Map<string, number>();
    tags.forEach((ids, i) =>
      ids.forEach((id) => {
        if (seen.has(id))
          errors.push(`Video ${i + 1}: un estudiante ya está etiquetado en el video ${seen.get(id)! + 1}`);
        else seen.set(id, i);
      }),
    );

    const studentIds = [...seen.keys()];
    const [enrolled, taken] = await Promise.all([
      this.prisma.courseStudent.findMany({
        where: {
          courseId: homework.courseId,
          studentId: { in: studentIds },
          state: 1,
          student: { state: 1 },
        },
        select: { studentId: true },
      }),
      this.prisma.submissionStudent.findMany({
        where: { homeworkId: homework.id, studentId: { in: studentIds } },
        include: { student: { select: publicUserSelect } },
      }),
    ]);

    const enrolledIds = new Set(enrolled.map((e) => e.studentId));
    const takenById = new Map(taken.map((t) => [t.studentId, t.student]));

    tags.forEach((ids, i) =>
      ids.forEach((id) => {
        if (!enrolledIds.has(id))
          errors.push(`Video ${i + 1}: hay un estudiante que no está matriculado en el curso`);
        const student = takenById.get(id);
        if (student)
          errors.push(`Video ${i + 1}: ${student.name} ${student.lastname} ya tiene una entrega en esta tarea`);
      }),
    );

    if (errors.length > 0) throw new BadRequestException(errors);
  }

  /** Un código de video no puede repetirse dentro de la misma tarea. */
  private async validateVideoCodes(homeworkId: string, codes: (number | undefined)[]) {
    const errors: string[] = [];
    const seen = new Map<number, number>();
    codes.forEach((code, i) => {
      if (code == null) return;
      if (seen.has(code))
        errors.push(`Video ${i + 1}: el código ${code} ya se usó en el video ${seen.get(code)! + 1}`);
      else seen.set(code, i);
    });

    if (seen.size > 0) {
      const taken = await this.prisma.submission.findMany({
        where: { homeworkId, state: 1, videoCode: { in: [...seen.keys()] } },
        select: { videoCode: true },
      });
      const takenCodes = new Set(taken.map((t) => t.videoCode));
      codes.forEach((code, i) => {
        if (code != null && takenCodes.has(code))
          errors.push(`Video ${i + 1}: el código ${code} ya existe en esta tarea`);
      });
    }

    if (errors.length > 0) throw new BadRequestException(errors);
  }

  async findAll(user: AuthUser, homeworkId?: string) {
    const where: Prisma.SubmissionWhereInput = { state: 1 };

    if (user.role === 'teacher') {
      where.homework = { state: 1, course: { teacherId: user.id, state: 1 } };
    }
    if (homeworkId) where.homeworkId = homeworkId;

    const submissions = await this.prisma.submission.findMany({
      where,
      include: {
        homework: { include: { course: true } },
        ...taggedStudentsInclude,
        evaluations: { include: { criterion: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });

    return { message: 'Submissions retrieved', data: submissions };
  }

  async findOne(id: string, user: AuthUser) {
    const submission = await this.prisma.submission.findFirst({
      where: { id, state: 1 },
      include: {
        homework: {
          include: {
            course: true,
            rubric: {
              include: {
                criteria: {
                  where: { state: 1 },
                  include: { levelDescriptors: true },
                },
              },
            },
          },
        },
        ...taggedStudentsInclude,
        evaluations: { include: { criterion: true } },
      },
    });
    if (!submission) throw new NotFoundException('Submission not found');

    if (user.role === 'teacher' && submission.homework.course.teacherId !== user.id)
      throw new ForbiddenException();

    return { message: 'Submission retrieved', data: submission };
  }

  /**
   * Informe PDF con el resultado por indicador. Solo existe una vez que el
   * docente publicó la nota y siempre refleja la última versión publicada.
   */
  async buildReport(id: string, user: AuthUser) {
    const submission = await this.prisma.submission.findFirst({
      where: { id, state: 1 },
      include: {
        homework: {
          include: {
            course: { include: { teacher: { select: publicUserSelect } } },
            rubric: {
              include: {
                criteria: {
                  where: { state: 1 },
                  orderBy: { orderIndex: 'asc' },
                  include: { levelDescriptors: true },
                },
              },
            },
          },
        },
        ...taggedStudentsInclude,
        evaluations: true,
      },
    });
    if (!submission) throw new NotFoundException('Submission not found');
    if (user.role === 'teacher' && submission.homework.course.teacherId !== user.id)
      throw new ForbiddenException();
    if (!submission.teacherReviewed)
      throw new BadRequestException('El informe estará disponible cuando publiques la nota');

    const { homework } = submission;
    const teacher = homework.course.teacher;
    const evaluationByCriterion = new Map(submission.evaluations.map((e) => [e.criterionId, e]));

    const pdf = await renderEvaluationReport({
      courseName: homework.course.name,
      homeworkName: homework.name,
      teacherName: `${teacher.name} ${teacher.lastname}`,
      students: submission.students.map(({ student }) => ({
        fullName: `${student.name} ${student.lastname}`,
        code: student.code,
      })),
      videoCode: submission.videoCode,
      publishedAt: submission.reviewSubmittedAt ?? new Date(),
      indicators: homework.rubric.criteria.flatMap((c) => {
        const ev = evaluationByCriterion.get(c.id);
        if (!ev) return [];
        return [
          {
            name: c.name,
            description: c.description,
            level: ev.finalLevel,
            levelDescriptor:
              c.levelDescriptors.find((d) => d.level === ev.finalLevel)?.description ?? null,
            teacherComment: ev.finalReasoning,
          },
        ];
      }),
    });

    const who = submission.students.map(({ student }) => student.lastname).join('-') || 'entrega';
    const fileName = `Informe - ${homework.name} - ${who}.pdf`.replace(/[\\/:*?"<>|]+/g, ' ');
    return { pdf, fileName };
  }

  /** Elimina la entrega y libera a sus estudiantes para que puedan volver a etiquetarse. */
  async remove(id: string, teacherId: string) {
    await this.findOwnedSubmission(id, teacherId);

    await this.prisma.$transaction([
      this.prisma.submissionStudent.deleteMany({ where: { submissionId: id } }),
      this.prisma.submission.update({
        where: { id },
        data: { state: 0, updatedUser: teacherId },
      }),
    ]);

    return { message: 'Submission deleted', data: null };
  }

  private async findOwnedSubmission(id: string, teacherId: string, requireReady = false) {
    const submission = await this.prisma.submission.findFirst({
      where: { id, state: 1 },
      include: {
        homework: { include: { course: true, rubric: { include: { criteria: { where: { state: 1 } } } } } },
      },
    });
    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.homework.course.teacherId !== teacherId) throw new ForbiddenException();
    if (requireReady && submission.status !== 'ready')
      throw new BadRequestException('El video de esta entrega aún no está listo');
    return submission;
  }

  async review(id: string, dto: ReviewSubmissionDto, teacherId: string) {
    const submission = await this.findOwnedSubmission(id, teacherId, true);

    const criterionIds = submission.homework.rubric.criteria.map((c) => c.id);
    const providedIds = dto.evaluations.map((e) => e.criterionId);

    const missing = criterionIds.filter((cid) => !providedIds.includes(cid));
    if (missing.length > 0)
      throw new BadRequestException(`Missing evaluations for criteria: ${missing.join(', ')}`);

    const extra = providedIds.filter((cid) => !criterionIds.includes(cid));
    if (extra.length > 0)
      throw new BadRequestException(`Invalid criteria IDs: ${extra.join(', ')}`);

    // El tiempo de revisión se congela al publicar la primera vez: las
    // correcciones posteriores no lo modifican.
    const timing = submission.teacherReviewed
      ? {}
      : {
          reviewStartedAt: submission.reviewStartedAt ?? new Date(),
          reviewSubmittedAt: new Date(),
          reviewDurationSeconds: this.accumulatedReviewSeconds(submission),
          reviewActiveSince: null,
        };

    await Promise.all(
      dto.evaluations.map((ev) =>
        this.prisma.submissionCriterionEvaluation.upsert({
          where: {
            submissionId_criterionId: { submissionId: id, criterionId: ev.criterionId },
          },
          update: {
            finalLevel: ev.finalLevel,
            finalReasoning: ev.finalReasoning,
            editedByTeacher: ev.editedByTeacher ?? true,
          },
          create: {
            submissionId: id,
            criterionId: ev.criterionId,
            finalLevel: ev.finalLevel,
            finalReasoning: ev.finalReasoning,
            editedByTeacher: ev.editedByTeacher ?? true,
          },
        }),
      ),
    );

    const updated = await this.prisma.submission.update({
      where: { id },
      data: {
        teacherReviewed: true,
        ...timing,
      },
      include: {
        evaluations: { include: { criterion: true } },
      },
    });

    return { message: 'Review submitted', data: updated };
  }

  /**
   * Abre (o reanuda) una sesión de revisión. El cronómetro solo corre mientras
   * la revisión está abierta; al cerrarla se llama a pauseReview.
   */
  async startReview(id: string, teacherId: string) {
    const submission = await this.findOwnedSubmission(id, teacherId, true);
    if (submission.teacherReviewed)
      return { message: 'Review already submitted', data: submission };

    const now = new Date();
    const updated = await this.prisma.submission.update({
      where: { id },
      data: {
        reviewStartedAt: submission.reviewStartedAt ?? now,
        // Una sesión que quedó abierta (p. ej. se cayó el navegador) se descarta:
        // no se sabe cuánto de ese tiempo fue revisión real.
        reviewActiveSince: now,
      },
    });

    return { message: 'Review started', data: updated };
  }

  /** Cierra la sesión de revisión abierta y suma sus segundos al acumulado. */
  async pauseReview(id: string, teacherId: string) {
    const submission = await this.findOwnedSubmission(id, teacherId);
    const activeSince = submission.reviewActiveSince;
    if (submission.teacherReviewed || !activeSince)
      return { message: 'No active review session', data: null };

    // Condición sobre reviewActiveSince: si llegan dos pausas a la vez solo cuenta una
    await this.prisma.submission.updateMany({
      where: { id, reviewActiveSince: activeSince, teacherReviewed: false },
      data: {
        reviewDurationSeconds: this.accumulatedReviewSeconds(submission),
        reviewActiveSince: null,
      },
    });

    return { message: 'Review paused', data: null };
  }

  /** Segundos ya acumulados + los de la sesión abierta (si la hay). */
  private accumulatedReviewSeconds(submission: {
    reviewDurationSeconds: number | null;
    reviewActiveSince: Date | null;
  }) {
    const current = submission.reviewActiveSince
      ? Math.max(0, Math.floor((Date.now() - submission.reviewActiveSince.getTime()) / 1000))
      : 0;
    return (submission.reviewDurationSeconds ?? 0) + current;
  }

  async retryAiEvaluation(id: string, teacherId: string) {
    await this.findOwnedSubmission(id, teacherId, true);

    await this.ai.runAiEvaluation(id);

    const updated = await this.prisma.submission.findFirst({
      where: { id },
      include: { evaluations: { include: { criterion: true } } },
    });

    return { message: 'AI evaluation completed', data: updated };
  }
}
