export interface Role {
  id: string;
  name: 'admin' | 'teacher' | 'student';
}

export interface User {
  id: string;
  name: string;
  lastname: string;
  /** Solo admin y docentes; los estudiantes no inician sesión. */
  email?: string | null;
  /** Código del estudiante (opcional). */
  code?: string | null;
  role: Role;
  state: number;
  createdAt: string;
}

export interface Course {
  id: string;
  name: string;
  teacherId: string;
  teacher?: User;
  state: number;
  createdAt: string;
}

export type HomeworkStatus = 'draft' | 'published' | 'closed';

export interface Homework {
  id: string;
  courseId: string;
  rubricId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  status: HomeworkStatus;
  course?: Course;
  rubric?: Rubric;
  _count?: { submissions: number };
}

export type PerformanceLevel = 'AD' | 'A' | 'B' | 'C';

export interface LevelDescriptor {
  id: string;
  criterionId: string;
  level: PerformanceLevel;
  description: string;
}

export interface RubricCriterion {
  id: string;
  rubricId: string;
  name: string;
  description?: string;
  orderIndex: number;
  levelDescriptors: LevelDescriptor[];
}

export interface Rubric {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  criteria: RubricCriterion[];
}

/** processing: difuminando/subiendo el video · ready: video listo · failed: error al procesar */
export type SubmissionStatus = 'processing' | 'ready' | 'failed';

/** Datos públicos de un estudiante (sin credenciales). */
export type StudentSummary = Pick<User, 'id' | 'name' | 'lastname' | 'code' | 'email'>;

export interface SubmissionStudent {
  id: string;
  submissionId: string;
  studentId: string;
  student: StudentSummary;
}

export interface Submission {
  id: string;
  homeworkId: string;
  videoUrl: string | null;
  /** Código del video ingresado por el docente al subirlo. */
  videoCode?: number | null;
  /** Duración del video en segundos. */
  videoDurationSeconds?: number | null;
  status: SubmissionStatus;
  processingError?: string | null;
  submittedAt: string;
  teacherReviewed: boolean;
  aiEvaluatedAt?: string;
  reviewStartedAt?: string;
  reviewSubmittedAt?: string;
  /** Segundos que el docente tuvo la revisión abierta hasta publicar la nota. */
  reviewDurationSeconds?: number | null;
  homework?: Homework & { course?: Course };
  /** Estudiantes etiquetados (varios = entrega grupal). */
  students: SubmissionStudent[];
  evaluations?: CriterionEvaluation[];
}

export interface CriterionEvaluation {
  id: string;
  submissionId: string;
  criterionId: string;
  aiLevel?: PerformanceLevel;
  aiReasoning?: string;
  aiGeneratedAt?: string;
  finalLevel: PerformanceLevel;
  finalReasoning: string;
  editedByTeacher: boolean;
  criterion?: RubricCriterion;
}

export interface ApiResponse<T> {
  statusCode: number;
  message: string;
  data: T;
}

export interface AuthUser {
  id: string;
  name: string;
  lastname: string;
  email: string;
  role: Role;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
