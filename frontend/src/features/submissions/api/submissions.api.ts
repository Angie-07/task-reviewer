import { apiClient, API_BASE_URL } from '@/lib/api-client';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { ApiResponse, PerformanceLevel, Submission } from '@/types';

export interface CriterionEvaluationPayload {
  criterionId: string;
  finalLevel: PerformanceLevel;
  finalReasoning: string;
  editedByTeacher?: boolean;
}

export interface ReviewSubmissionPayload {
  evaluations: CriterionEvaluationPayload[];
}

export async function getSubmissions(): Promise<Submission[]> {
  const { data } = await apiClient.get<ApiResponse<Submission[]>>('/submissions');
  return data.data;
}

export async function getSubmissionsByHomework(homeworkId: string): Promise<Submission[]> {
  const { data } = await apiClient.get<ApiResponse<Submission[]>>('/submissions', {
    params: { homeworkId },
  });
  return data.data;
}

export async function getSubmission(id: string): Promise<Submission> {
  const { data } = await apiClient.get<ApiResponse<Submission>>(`/submissions/${id}`);
  return data.data;
}

export async function startReview(id: string): Promise<Submission> {
  const { data } = await apiClient.post<ApiResponse<Submission>>(`/submissions/${id}/start-review`);
  return data.data;
}

export async function pauseReview(id: string): Promise<void> {
  await apiClient.post(`/submissions/${id}/pause-review`);
}

/**
 * Pausa la revisión cuando la pestaña se cierra o recarga: `keepalive` deja
 * que la petición termine aunque la página ya se esté descargando.
 */
export function pauseReviewOnUnload(id: string) {
  const token = useAuthStore.getState().accessToken;
  void fetch(`${API_BASE_URL}/submissions/${id}/pause-review`, {
    method: 'POST',
    keepalive: true,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  }).catch(() => undefined);
}

export async function reviewSubmission(id: string, payload: ReviewSubmissionPayload): Promise<Submission> {
  const { data } = await apiClient.patch<ApiResponse<Submission>>(`/submissions/${id}/review`, payload);
  return data.data;
}

export async function retryAiEvaluation(id: string): Promise<Submission> {
  const { data } = await apiClient.post<ApiResponse<Submission>>(`/submissions/${id}/retry-ai`);
  return data.data;
}

export const MAX_VIDEOS_PER_BATCH = 15;
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;

export interface VideoAssignment {
  file: File;
  /** Estudiantes que aparecen en el video (varios = entrega grupal). */
  studentIds: string[];
  /** Código del video ingresado por el docente. */
  videoCode?: number;
  /** Duración del video en segundos (leída del archivo en el navegador). */
  durationSeconds?: number;
}

/**
 * Sube una tanda de videos de una tarea. El backend responde en cuanto recibe
 * los archivos; el difuminado y la evaluación con IA siguen en segundo plano.
 */
export async function bulkUploadSubmissions(
  homeworkId: string,
  items: VideoAssignment[],
  onProgress?: (pct: number) => void,
): Promise<Submission[]> {
  const form = new FormData();
  items.forEach((item) => form.append('files', item.file));
  form.append(
    'assignments',
    JSON.stringify(
      items.map((i) => ({
        studentIds: i.studentIds,
        videoCode: i.videoCode,
        durationSeconds: i.durationSeconds,
      })),
    ),
  );

  const { data } = await apiClient.post<ApiResponse<Submission[]>>(
    `/homeworks/${homeworkId}/submissions/bulk`,
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 0,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
      },
    },
  );
  return data.data;
}

export async function deleteSubmission(id: string): Promise<void> {
  await apiClient.delete(`/submissions/${id}`);
}
