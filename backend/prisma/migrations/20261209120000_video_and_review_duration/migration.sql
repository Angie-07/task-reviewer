-- Duración del video subido y sesión activa de revisión del docente
ALTER TABLE "submission"
ADD COLUMN "video_duration_seconds" INTEGER,
ADD COLUMN "review_active_since" TIMESTAMPTZ;
