import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  BadRequestException,
  StreamableFile,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { extname } from 'node:path';
import { SubmissionsService } from './submissions.service';
import { ReviewSubmissionDto } from './dto/review-submission.dto';
import { MAX_VIDEOS_PER_BATCH, MAX_VIDEO_SIZE_BYTES } from './dto/bulk-upload.dto';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Roles('teacher', 'admin')
  @Get()
  findAll(
    @CurrentUser() user: any,
    @Query('homeworkId', new ParseUUIDPipe({ optional: true })) homeworkId?: string,
  ) {
    return this.submissionsService.findAll(user, homeworkId);
  }

  @Roles('teacher', 'admin')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.submissionsService.findOne(id, user);
  }

  /** Descarga el informe PDF de resultados por indicador (nota ya publicada). */
  @Roles('teacher', 'admin')
  @Get(':id/report')
  async report(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    const { pdf, fileName } = await this.submissionsService.buildReport(id, user);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      length: pdf.length,
    });
  }

  @Roles('teacher')
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.submissionsService.remove(id, user.id);
  }

  @Roles('teacher')
  @Post(':id/start-review')
  startReview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.submissionsService.startReview(id, user.id);
  }

  @Roles('teacher')
  @Post(':id/pause-review')
  pauseReview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.submissionsService.pauseReview(id, user.id);
  }

  @Roles('teacher')
  @Patch(':id/review')
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewSubmissionDto,
    @CurrentUser() user: any,
  ) {
    return this.submissionsService.review(id, dto, user.id);
  }

  @Roles('teacher')
  @Post(':id/retry-ai')
  retryAi(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.submissionsService.retryAiEvaluation(id, user.id);
  }
}

/** Subida masiva de videos de una tarea por parte del docente. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('homeworks/:homeworkId/submissions')
export class HomeworkSubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Roles('teacher')
  @Post('bulk')
  @UseInterceptors(
    FilesInterceptor('files', MAX_VIDEOS_PER_BATCH, {
      // En disco y no en memoria: una tanda puede pesar hasta 15 × 50 MB
      storage: diskStorage({
        destination: tmpdir(),
        filename: (_, file, cb) => {
          const ext = extname(file.originalname).toLowerCase();
          const safeExt = /^\.[a-z0-9]{1,5}$/.test(ext) ? ext : '.mp4';
          cb(null, `upload-${randomUUID()}${safeExt}`);
        },
      }),
      limits: { fileSize: MAX_VIDEO_SIZE_BYTES },
      fileFilter: (_, file, cb) => {
        if (!file.mimetype.startsWith('video/'))
          return cb(new BadRequestException('Solo se permiten archivos de video'), false);
        cb(null, true);
      },
    }),
  )
  bulkUpload(
    @Param('homeworkId', ParseUUIDPipe) homeworkId: string,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body('assignments') assignments: string | undefined,
    @CurrentUser() user: any,
  ) {
    return this.submissionsService.bulkCreate(homeworkId, files ?? [], assignments, user.id);
  }
}
