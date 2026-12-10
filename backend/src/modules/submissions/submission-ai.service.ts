import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { GeminiService } from './gemini.service';

@Injectable()
export class SubmissionAiService {
  private readonly logger = new Logger(SubmissionAiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiService,
  ) {}

  async runAiEvaluation(submissionId: string): Promise<void> {
    const submission = await this.prisma.submission.findFirst({
      where: { id: submissionId, state: 1 },
      include: {
        homework: {
          include: {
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
      },
    });

    if (!submission) throw new NotFoundException('Submission not found');
    if (!submission.videoUrl) throw new NotFoundException('Submission video not available');

    const criteria = submission.homework.rubric.criteria;
    const results = await this.gemini.evaluateVideo(
      submission.videoUrl,
      submission.homework.rubric.name,
      criteria,
    );

    const now = new Date();

    await Promise.all(
      results.map((r) =>
        this.prisma.submissionCriterionEvaluation.upsert({
          where: {
            submissionId_criterionId: {
              submissionId,
              criterionId: r.criterionId,
            },
          },
          update: {
            aiLevel: r.level,
            aiReasoning: r.reasoning,
            aiGeneratedAt: now,
          },
          create: {
            submissionId,
            criterionId: r.criterionId,
            aiLevel: r.level,
            aiReasoning: r.reasoning,
            aiGeneratedAt: now,
            // finalLevel/finalReasoning will be set by teacher on review
            finalLevel: r.level,
            finalReasoning: r.reasoning,
            editedByTeacher: false,
          },
        }),
      ),
    );

    await this.prisma.submission.update({
      where: { id: submissionId },
      data: { aiEvaluatedAt: now },
    });

    this.logger.log(`AI evaluation completed for submission ${submissionId}`);
  }
}
