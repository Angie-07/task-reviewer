/**
 * Datos de prueba del grupo experimental: 37 videos revisados repartidos entre
 * 3 docentes, cada uno con su curso "Ciencia, Tecnología y Ambiente 5to
 * Secundaria", la rúbrica "Tarea 1" y la tarea "Tarea 1".
 *
 *   pnpm ts-node prisma/seed-experimental.ts          # crea los datos
 *   pnpm ts-node prisma/seed-experimental.ts --clean  # los elimina
 *
 *   pnpm ts-node prisma/seed-experimental.ts --evaluations
 *     # solo carga/actualiza las evaluaciones en entregas ya creadas
 *
 * Los estudiantes de prueba se identifican por su código EXP-01…EXP-37.
 * Las evaluaciones (nota + retroalimentación por criterio) salen de
 * prisma/data/evaluaciones-experimental.tsv: la fila N es el video de código N.
 * Se guardan como evaluación IA y como nota final publicada (sin edición del docente).
 */
import { PerformanceLevel, Prisma, PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CRITERIA } from './data/rubrica-signo';

const prisma = new PrismaClient();

const COURSE_NAME = 'Ciencia, Tecnología y Ambiente 5to Secundaria';
const RUBRIC_NAME = 'Tarea 1';
const HOMEWORK_NAME = 'Tarea 1';
const STUDENT_CODE_PREFIX = 'EXP-';

/** Docentes y rango de códigos de video que revisa cada una. */
const TEACHERS = [
  { name: 'Fanny', lastname: 'Beltran', email: 'docentefanny@myspace.com', codes: [1, 13] },
  { name: 'Cindy', lastname: 'Montero', email: 'docentecindy@myspace.com', codes: [14, 25] },
  { name: 'Digna', lastname: 'Rojas', email: 'docentedigna@myspace.com', codes: [26, 37] },
] as const;

/** Docentes que crea este script (se borran con --clean). Fanny ya existía. */
const CREATED_TEACHER_EMAILS = ['docentecindy@myspace.com', 'docentedigna@myspace.com'];

/** [código de video, duración del video (s), duración de la revisión (s)] — grupo Experimental. */
const VIDEOS: [number, number, number][] = [
  [1, 242, 338], [2, 137, 230], [3, 696, 766], [4, 274, 341], [5, 430, 504],
  [6, 92, 168], [7, 60, 122], [8, 251, 307], [9, 650, 727], [10, 200, 294],
  [11, 93, 149], [12, 39, 146], [13, 337, 407], [14, 47, 145], [15, 66, 138],
  [16, 105, 197], [17, 96, 190], [18, 100, 172], [19, 277, 341], [20, 127, 231],
  [21, 90, 157], [22, 103, 191], [23, 91, 146], [24, 97, 153], [25, 100, 205],
  [26, 71, 156], [27, 100, 196], [28, 88, 138], [29, 95, 174], [30, 127, 172],
  [31, 101, 200], [32, 209, 280], [33, 139, 230], [34, 115, 170], [35, 80, 182],
  [36, 96, 166], [37, 91, 195],
];


const EVALUATIONS_FILE = join(__dirname, 'data', 'evaluaciones-experimental.tsv');
const LEVELS: PerformanceLevel[] = ['AD', 'A', 'B', 'C'];

type Evaluation = { level: PerformanceLevel; reasoning: string };

/**
 * Lee el TSV: una fila por video (código = número de fila) y, por cada
 * criterio, dos columnas: "N. Criterio (Nota)" y "N. Criterio".
 */
function loadEvaluations(): Map<number, Evaluation[]> {
  const [header, ...rows] = readFileSync(EVALUATIONS_FILE, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => line.split('\t'));

  CRITERIA.forEach((c, i) => {
    const expected = [`${i + 1}. ${c.name} (Nota)`, `${i + 1}. ${c.name}`];
    if (header[i * 2]?.trim() !== expected[0] || header[i * 2 + 1]?.trim() !== expected[1])
      throw new Error(`Columna inesperada para el criterio "${c.name}" en ${EVALUATIONS_FILE}`);
  });
  if (rows.length !== VIDEOS.length)
    throw new Error(`Se esperaban ${VIDEOS.length} filas de evaluaciones y hay ${rows.length}`);

  return new Map(
    rows.map((cols, r) => [
      r + 1,
      CRITERIA.map((c, i) => {
        const level = cols[i * 2]?.trim() as PerformanceLevel;
        const reasoning = cols[i * 2 + 1]?.trim();
        if (!LEVELS.includes(level) || !reasoning)
          throw new Error(`Video ${r + 1}, criterio "${c.name}": nota o retroalimentación inválida`);
        return { level, reasoning };
      }),
    ]),
  );
}

/** La IA evalúa unos minutos después de subido el video. */
const AI_DELAY_S = 5 * 60;

function evaluationRows(
  criteria: { id: string }[],
  evaluations: Evaluation[],
  aiGeneratedAt: Date,
) {
  return criteria.map((criterion, i) => ({
    criterionId: criterion.id,
    aiLevel: evaluations[i].level,
    aiReasoning: evaluations[i].reasoning,
    aiGeneratedAt,
    finalLevel: evaluations[i].level,
    finalReasoning: evaluations[i].reasoning,
    editedByTeacher: false,
  }));
}

const HOMEWORK_START = new Date('2026-11-16T08:00:00-05:00');
const HOMEWORK_END = new Date('2026-11-30T23:59:00-05:00');
/** Las entregas se suben el 20/11 y cada docente las revisa seguidas desde el 01/12. */
const UPLOAD_DAY = new Date('2026-11-20T15:00:00-05:00');
const REVIEW_DAY = new Date('2026-12-01T09:00:00-05:00');
const GAP_BETWEEN_REVIEWS_S = 60;

const pad = (n: number) => String(n).padStart(2, '0');
const addSeconds = (d: Date, s: number) => new Date(d.getTime() + s * 1000);

async function findTeachers() {
  return prisma.user.findMany({
    where: { email: { in: TEACHERS.map((t) => t.email) }, role: { name: 'teacher' } },
  });
}

async function clean() {
  const teachers = await findTeachers();
  const teacherIds = teachers.map((t) => t.id);
  const courses = await prisma.course.findMany({
    where: { name: COURSE_NAME, teacherId: { in: teacherIds } },
    select: { id: true },
  });
  const courseIds = courses.map((c) => c.id);
  const homeworks = await prisma.homework.findMany({
    where: { courseId: { in: courseIds } },
    select: { id: true },
  });
  const homeworkIds = homeworks.map((h) => h.id);
  const rubrics = await prisma.rubric.findMany({
    where: { name: RUBRIC_NAME, ownerId: { in: teacherIds } },
    select: { id: true },
  });
  const rubricIds = rubrics.map((r) => r.id);

  await prisma.$transaction([
    prisma.submissionCriterionEvaluation.deleteMany({ where: { submission: { homeworkId: { in: homeworkIds } } } }),
    prisma.submissionStudent.deleteMany({ where: { homeworkId: { in: homeworkIds } } }),
    prisma.submission.deleteMany({ where: { homeworkId: { in: homeworkIds } } }),
    prisma.homework.deleteMany({ where: { id: { in: homeworkIds } } }),
    prisma.rubricCriterionLevelDescriptor.deleteMany({ where: { criterion: { rubricId: { in: rubricIds } } } }),
    prisma.rubricCriterion.deleteMany({ where: { rubricId: { in: rubricIds } } }),
    prisma.rubric.deleteMany({ where: { id: { in: rubricIds } } }),
    prisma.courseStudent.deleteMany({ where: { courseId: { in: courseIds } } }),
    prisma.course.deleteMany({ where: { id: { in: courseIds } } }),
    prisma.user.deleteMany({ where: { code: { startsWith: STUDENT_CODE_PREFIX } } }),
    prisma.user.deleteMany({ where: { email: { in: CREATED_TEACHER_EMAILS } } }),
  ]);
  console.log('Datos del grupo experimental eliminados');
}

async function seed() {
  const teacherRole = await prisma.role.findUniqueOrThrow({ where: { name: 'teacher' } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { name: 'student' } });

  const evaluationsByCode = loadEvaluations();

  const existing = await prisma.user.count({ where: { code: { startsWith: STUDENT_CODE_PREFIX } } });
  if (existing > 0) throw new Error('Los datos ya existen: ejecuta primero con --clean');

  await prisma.$transaction(
    async (tx) => {
      for (const t of TEACHERS) {
        // Las docentes nuevas se crean sin contraseña: el admin la asigna desde Usuarios
        const teacher =
          (await tx.user.findFirst({ where: { email: t.email, state: 1 } })) ??
          (await tx.user.create({
            data: { name: t.name, lastname: t.lastname, email: t.email, roleId: teacherRole.id },
          }));

        const course = await tx.course.create({
          data: { name: COURSE_NAME, teacherId: teacher.id, createdUser: teacher.id },
        });

        const rubric = await tx.rubric.create({
          data: {
            name: RUBRIC_NAME,
            ownerId: teacher.id,
            criteria: {
              create: CRITERIA.map((c, i) => ({
                name: c.name,
                orderIndex: i,
                levelDescriptors: {
                  create: (Object.keys(c.levels) as PerformanceLevel[]).map((level) => ({
                    level,
                    description: c.levels[level],
                  })),
                },
              })),
            },
          },
          include: { criteria: { orderBy: { orderIndex: 'asc' } } },
        });

        const homework = await tx.homework.create({
          data: {
            courseId: course.id,
            rubricId: rubric.id,
            name: HOMEWORK_NAME,
            description:
              'Video sobre la descomposición de la materia orgánica por microorganismos, su relación con los ciclos del carbono y nitrógeno y su vínculo con la Pascua. Grupo experimental.',
            startDate: HOMEWORK_START,
            endDate: HOMEWORK_END,
            status: 'published',
            createdUser: teacher.id,
          },
        });

        const [from, to] = t.codes;
        let reviewCursor = REVIEW_DAY;
        for (const [code, videoSeconds, reviewSeconds] of VIDEOS.filter(([c]) => c >= from && c <= to)) {
          const student = await tx.user.create({
            data: {
              name: 'Estudiante',
              lastname: `Exp ${pad(code)}`,
              code: `${STUDENT_CODE_PREFIX}${pad(code)}`,
              roleId: studentRole.id,
            },
          });
          await tx.courseStudent.create({ data: { courseId: course.id, studentId: student.id } });

          const reviewStartedAt = reviewCursor;
          const reviewSubmittedAt = addSeconds(reviewStartedAt, reviewSeconds);
          reviewCursor = addSeconds(reviewSubmittedAt, GAP_BETWEEN_REVIEWS_S);

          const submittedAt = addSeconds(UPLOAD_DAY, code * 60);
          const aiEvaluatedAt = addSeconds(submittedAt, AI_DELAY_S);

          await tx.submission.create({
            data: {
              homeworkId: homework.id,
              videoCode: code,
              videoDurationSeconds: videoSeconds,
              status: 'ready',
              submittedAt,
              aiEvaluatedAt,
              reviewStartedAt,
              reviewSubmittedAt,
              reviewDurationSeconds: reviewSeconds,
              teacherReviewed: true,
              createdUser: teacher.id,
              students: { create: { studentId: student.id, homeworkId: homework.id } },
              evaluations: {
                create: evaluationRows(rubric.criteria, evaluationsByCode.get(code)!, aiEvaluatedAt),
              },
            },
          });
        }
        console.log(`${t.name} ${t.lastname}: videos ${from}–${to}`);
      }
    },
    { timeout: 120_000 },
  );
  console.log(`${VIDEOS.length} entregas del grupo experimental creadas`);
}

/** Carga (o reemplaza) las evaluaciones en las entregas ya creadas por este script. */
async function seedEvaluations() {
  const evaluationsByCode = loadEvaluations();
  const teachers = await findTeachers();
  const submissions = await prisma.submission.findMany({
    where: {
      state: 1,
      videoCode: { not: null },
      homework: {
        name: HOMEWORK_NAME,
        course: { name: COURSE_NAME, teacherId: { in: teachers.map((t) => t.id) } },
      },
    },
    include: {
      homework: {
        include: { rubric: { include: { criteria: { where: { state: 1 }, orderBy: { orderIndex: 'asc' } } } } },
      },
    },
  });
  if (submissions.length === 0) throw new Error('No hay entregas: ejecuta primero el script sin flags');

  const ops: Prisma.PrismaPromise<unknown>[] = [];
  for (const sub of submissions) {
    const evaluations = evaluationsByCode.get(sub.videoCode!);
    if (!evaluations) continue;
    const aiEvaluatedAt = sub.aiEvaluatedAt ?? addSeconds(sub.submittedAt, AI_DELAY_S);
    ops.push(
      prisma.submissionCriterionEvaluation.deleteMany({ where: { submissionId: sub.id } }),
      prisma.submissionCriterionEvaluation.createMany({
        data: evaluationRows(sub.homework.rubric.criteria, evaluations, aiEvaluatedAt).map((e) => ({
          ...e,
          submissionId: sub.id,
        })),
      }),
      prisma.submission.update({ where: { id: sub.id }, data: { aiEvaluatedAt } }),
    );
  }
  await prisma.$transaction(ops);
  console.log(`Evaluaciones cargadas en ${ops.length / 3} entregas`);
}

(process.argv.includes('--clean')
  ? clean()
  : process.argv.includes('--evaluations')
    ? seedEvaluations()
    : seed())
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
