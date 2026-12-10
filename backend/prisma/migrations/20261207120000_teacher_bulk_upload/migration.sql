-- Nota: los ids son TEXT para coincidir con la BD creada por 20260420183327_init.
-- Los estudiantes ya no inician sesión: el docente sube los videos y los
-- etiqueta con uno o más estudiantes (submission_student). Los grupos
-- predefinidos (homework_group) se reemplazan por esas etiquetas.

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('processing', 'ready', 'failed');

-- AlterTable: estudiantes sin credenciales + código opcional
ALTER TABLE "user" ADD COLUMN "code" TEXT,
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "password" DROP NOT NULL;

CREATE UNIQUE INDEX "user_code_key" ON "user"("code");

-- AlterTable: estado de procesamiento de la entrega
ALTER TABLE "submission"
ADD COLUMN "created_user" TEXT,
ADD COLUMN "updated_user" TEXT,
ADD COLUMN "processing_error" TEXT,
ADD COLUMN "status" "SubmissionStatus" NOT NULL DEFAULT 'processing',
ALTER COLUMN "video_url" DROP NOT NULL;

-- Las entregas existentes ya tienen su video procesado
UPDATE "submission" SET "status" = 'ready';

-- CreateTable
CREATE TABLE "submission_student" (
    "id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "homework_id" TEXT NOT NULL,

    CONSTRAINT "submission_student_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "submission_student_submission_id_idx" ON "submission_student"("submission_id");
CREATE UNIQUE INDEX "submission_student_homework_id_student_id_key" ON "submission_student"("homework_id", "student_id");

ALTER TABLE "submission_student" ADD CONSTRAINT "submission_student_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "submission_student" ADD CONSTRAINT "submission_student_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "submission_student" ADD CONSTRAINT "submission_student_homework_id_fkey" FOREIGN KEY ("homework_id") REFERENCES "homework"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Migrar datos: entregas individuales (solo las activas)
INSERT INTO "submission_student" ("id", "submission_id", "student_id", "homework_id")
SELECT gen_random_uuid()::text, s."id", s."student_id", s."homework_id"
FROM "submission" s
WHERE s."student_id" IS NOT NULL AND s."state" = 1
ON CONFLICT ("homework_id", "student_id") DO NOTHING;

-- Migrar datos: entregas grupales -> un registro por miembro del grupo
INSERT INTO "submission_student" ("id", "submission_id", "student_id", "homework_id")
SELECT gen_random_uuid()::text, s."id", m."student_id", s."homework_id"
FROM "submission" s
JOIN "homework_group_member" m ON m."group_id" = s."group_id"
WHERE s."group_id" IS NOT NULL AND s."state" = 1
ON CONFLICT ("homework_id", "student_id") DO NOTHING;

-- Eliminar el modelo de grupos
ALTER TABLE "submission" DROP CONSTRAINT "submission_student_id_fkey";
ALTER TABLE "submission" DROP CONSTRAINT "submission_group_id_fkey";
ALTER TABLE "submission" DROP COLUMN "group_id", DROP COLUMN "student_id";

ALTER TABLE "homework_group_member" DROP CONSTRAINT "homework_group_member_group_id_fkey";
ALTER TABLE "homework_group_member" DROP CONSTRAINT "homework_group_member_student_id_fkey";
ALTER TABLE "homework_group" DROP CONSTRAINT "homework_group_homework_id_fkey";
DROP TABLE "homework_group_member";
DROP TABLE "homework_group";

ALTER TABLE "homework" DROP COLUMN "is_group";
