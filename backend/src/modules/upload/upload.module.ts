import { Module } from '@nestjs/common';
import { UploadService } from './upload.service';
import { FaceBlurService } from './face-blur.service';

@Module({
  providers: [UploadService, FaceBlurService],
  exports: [UploadService, FaceBlurService],
})
export class UploadModule {}
