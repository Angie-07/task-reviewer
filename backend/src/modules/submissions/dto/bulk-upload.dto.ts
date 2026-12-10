import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export const MAX_VIDEOS_PER_BATCH = 15;
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB (límite del bucket)

/** Estudiantes etiquetados en un video. Varios estudiantes = video grupal. */
export class VideoAssignmentDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Cada video debe tener al menos un estudiante' })
  @ArrayUnique()
  @IsUUID('all', { each: true })
  studentIds: string[];
}

/** Campo `assignments` del multipart: una entrada por archivo, en el mismo orden. */
export class BulkUploadAssignmentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_VIDEOS_PER_BATCH)
  @ValidateNested({ each: true })
  @Type(() => VideoAssignmentDto)
  assignments: VideoAssignmentDto[];
}
