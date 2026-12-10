import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const MAX_VIDEOS_PER_BATCH = 15;
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB (límite del bucket)
export const MAX_VIDEO_DURATION_SECONDS = 6 * 60 * 60;

/** Estudiantes etiquetados en un video. Varios estudiantes = video grupal. */
export class VideoAssignmentDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Cada video debe tener al menos un estudiante' })
  @ArrayUnique()
  @IsUUID('all', { each: true })
  studentIds: string[];

  /** Código del video ingresado por el docente. */
  @IsOptional()
  @IsInt({ message: 'El código de video debe ser un número entero' })
  @Min(1, { message: 'El código de video debe ser mayor que 0' })
  @Max(2_147_483_647)
  videoCode?: number;

  /** Duración del video en segundos, leída por el navegador al seleccionarlo. */
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(MAX_VIDEO_DURATION_SECONDS)
  durationSeconds?: number;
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
