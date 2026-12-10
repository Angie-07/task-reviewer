import { Module } from '@nestjs/common';
import { UploadModule } from '@/modules/upload/upload.module';
import { SubmissionsService } from './submissions.service';
import {
  HomeworkSubmissionsController,
  SubmissionsController,
} from './submissions.controller';
import { GeminiService } from './gemini.service';
import { SubmissionAiService } from './submission-ai.service';
import { SubmissionProcessorService } from './submission-processor.service';

@Module({
  imports: [UploadModule],
  controllers: [SubmissionsController, HomeworkSubmissionsController],
  providers: [
    SubmissionsService,
    GeminiService,
    SubmissionAiService,
    SubmissionProcessorService,
  ],
})
export class SubmissionsModule {}
