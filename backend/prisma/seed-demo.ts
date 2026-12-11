/**
 * Datos para la demostración: una docente, su curso, la rúbrica SIGNO, una
 * tarea publicada y un estudiante matriculado, listos para subir un video.
 *
 *   npx ts-node -P tsconfig.json prisma/seed-demo.ts          # crea los datos
 *   npx ts-node -P tsconfig.json prisma/seed-demo.ts --clean  # los elimina
 *
 * La contraseña de la docente se toma de DEMO_TEACHER_PASSWORD (o la de abajo).
 */
import 'dotenv/config';
import { PerformanceLevel, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { CRITERIA } from './data/rubrica-signo';

const prisma = new PrismaClient();

const TEACHER = {
  name: 'Docente',
  lastname: 'Demo',
  email: 'docente.demo@myspace.com',
  password: process.env.DEMO_TEACHER_PASSWORD || 'Demo2026!',
};
const STUDENT = { name: 'Estudiante', lastname: 'Demo', code: 'DEMO-01' };
const COURSE_NAME = 'Ciencia, Tecnología y Ambiente 5to Secundaria (Demo)';
const RUBRIC_NAME = 'Rúbrica SIGNO';
const HOMEWORK = {
  name: 'Tarea Demo: La descomposición y la Pascua',
  description:
    'Elabora un video explicando cómo los microorganismos descomponen la materia orgánica, su relación con los ciclos del carbono y del nitrógeno y su vínculo con la Pascua.',
};

async function clean() {
  const teacher = await prisma.user.findUnique({ where: { email: TEACHER.email } });
  const student = await prisma.user.findUnique({ where: { code: STUDENT.code } });
  if (!teacher && !student) return console.log('No hay datos de demo');

  const courseIds = teacher
    ? (await prisma.course.findMany({ where: { teacherId: teacher.id }, select: { id: true } })).map((c) => c.id)
    : [];
  const homeworkIds = (
    await prisma.homework.findMany({ where: { courseId: { in: courseIds } }, select: { id: true } })
  ).map((h) => h.id);
  const rubricIds = teacher
    ? (await prisma.rubric.findMany({ where: { ownerId: teacher.id }, select: { id: true } })).map((r) => r.id)
    : [];

  await prisma.$transaction([
    prisma.submissionCriterionEvaluation.deleteMany({ where: { submission: { homeworkId: { in: homeworkIds } } } }),
    prisma.submissionStudent.deleteMany({ where: { homeworkId: { in: homeworkIds } } }),
    prisma.submission.deleteMany({ where: { homeworkId: { in: homeworkIds } } }),
    prisma.homework.deleteMany({ where: { id: { in: homeworkIds } } }),
    prisma.rubricCriterionLevelDescriptor.deleteMany({ where: { criterion: { rubricId: { in: rubricIds } } } }),
    prisma.rubricCriterion.deleteMany({ where: { rubricId: { in: rubricIds } } }),
    prisma.rubric.deleteMany({ where: { id: { in: rubricIds } } }),
    prisma.courseStudent.deleteMany({
      where: { OR: [{ courseId: { in: courseIds } }, ...(student ? [{ studentId: student.id }] : [])] },
    }),
    prisma.course.deleteMany({ where: { id: { in: courseIds } } }),
    prisma.user.deleteMany({ where: { OR: [{ email: TEACHER.email }, { code: STUDENT.code }] } }),
  ]);
  console.log('Datos de demo eliminados');
}

async function seed() {
  const exists = await prisma.user.count({
    where: { OR: [{ email: TEACHER.email }, { code: STUDENT.code }] },
  });
  if (exists > 0) throw new Error('La demo ya existe: ejecuta primero con --clean');

  const [teacherRole, studentRole] = await Promise.all([
    prisma.role.findUniqueOrThrow({ where: { name: 'teacher' } }),
    prisma.role.findUniqueOrThrow({ where: { name: 'student' } }),
  ]);
  const password = await bcrypt.hash(TEACHER.password, 10);

  const now = new Date();
  const inTwoWeeks = new Date(now.getTime() + 14 * 24 * 3600 * 1000);

  await prisma.$transaction(async (tx) => {
    const teacher = await tx.user.create({
      data: {
        name: TEACHER.name,
        lastname: TEACHER.lastname,
        email: TEACHER.email,
        password,
        roleId: teacherRole.id,
      },
    });
    const student = await tx.user.create({
      data: { ...STUDENT, roleId: studentRole.id },
    });

    const course = await tx.course.create({
      data: {
        name: COURSE_NAME,
        teacherId: teacher.id,
        createdUser: teacher.id,
        students: { create: { studentId: student.id } },
      },
    });

    const rubric = await tx.rubric.create({
      data: {
        name: RUBRIC_NAME,
        description: 'Video sobre la descomposición de la materia orgánica y su vínculo con la Pascua.',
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
    });

    await tx.homework.create({
      data: {
        courseId: course.id,
        rubricId: rubric.id,
        name: HOMEWORK.name,
        description: HOMEWORK.description,
        startDate: now,
        endDate: inTwoWeeks,
        status: 'published',
        createdUser: teacher.id,
      },
    });
  });

  console.log('Demo creada:');
  console.log(`  Docente:    ${TEACHER.email} / ${TEACHER.password}`);
  console.log(`  Estudiante: ${STUDENT.name} ${STUDENT.lastname} (${STUDENT.code})`);
  console.log(`  Curso:      ${COURSE_NAME}`);
  console.log(`  Rúbrica:    ${RUBRIC_NAME} (${CRITERIA.length} criterios)`);
  console.log(`  Tarea:      ${HOMEWORK.name}`);
}

(process.argv.includes('--clean') ? clean() : seed())
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
