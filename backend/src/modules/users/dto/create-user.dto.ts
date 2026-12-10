import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  name: string;

  @IsString()
  lastname: string;

  /** Obligatorio para admin y docente; los estudiantes no inician sesión. */
  @IsOptional()
  @IsEmail()
  email?: string;

  /** Obligatorio para admin y docente; los estudiantes no inician sesión. */
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  /** Código del estudiante (opcional). */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @IsUUID()
  roleId: string;
}
