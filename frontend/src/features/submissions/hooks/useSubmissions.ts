import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import {
  getSubmissions,
  getSubmission,
  getSubmissionsByHomework,
  bulkUploadSubmissions,
  deleteSubmission,
  startReview,
  reviewSubmission,
  retryAiEvaluation,
  downloadSubmissionReport,
  VideoAssignment,
  ReviewSubmissionPayload,
} from '@/features/submissions/api/submissions.api';
import { HOMEWORKS_QUERY_KEY } from '@/features/homeworks/hooks/useHomeworks';
import { Submission } from '@/types';
import { getApiErrorMessage } from '@/lib/utils';

export const SUBMISSIONS_QUERY_KEY = ['submissions'];

export function useSubmissions() {
  return useQuery({ queryKey: SUBMISSIONS_QUERY_KEY, queryFn: getSubmissions });
}

const AI_WAIT_MS = 30 * 60 * 1000;

/**
 * Una entrega sigue "en curso" mientras se procesa el video o se espera la
 * evaluación IA (pasados 30 min sin IA se asume que falló y se puede reintentar).
 */
export function isSubmissionPending(s: Submission) {
  if (s.status === 'processing') return true;
  return (
    s.status === 'ready' &&
    !s.aiEvaluatedAt &&
    !s.teacherReviewed &&
    Date.now() - new Date(s.submittedAt).getTime() < AI_WAIT_MS
  );
}

export function useSubmissionsByHomework(homeworkId: string | null) {
  return useQuery({
    queryKey: [...SUBMISSIONS_QUERY_KEY, 'homework', homeworkId],
    queryFn: () => getSubmissionsByHomework(homeworkId!),
    enabled: !!homeworkId,
    // Refrescar mientras haya videos procesándose en segundo plano
    refetchInterval: (query) => (query.state.data?.some(isSubmissionPending) ? 5000 : false),
  });
}

export function useSubmission(id: string | null) {
  return useQuery({
    queryKey: [...SUBMISSIONS_QUERY_KEY, id],
    queryFn: () => getSubmission(id!),
    enabled: !!id,
  });
}

export function useBulkUploadSubmissions(homeworkId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      items,
      onProgress,
    }: {
      items: VideoAssignment[];
      onProgress?: (pct: number) => void;
    }) => bulkUploadSubmissions(homeworkId, items, onProgress),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: SUBMISSIONS_QUERY_KEY });
      qc.invalidateQueries({ queryKey: HOMEWORKS_QUERY_KEY });
      notifications.show({
        color: 'green',
        title: 'Videos recibidos',
        message: `${created.length} video(s) se están procesando. Puedes seguir trabajando mientras tanto.`,
      });
    },
  });
}

export function useDeleteSubmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteSubmission,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SUBMISSIONS_QUERY_KEY });
      qc.invalidateQueries({ queryKey: HOMEWORKS_QUERY_KEY });
      notifications.show({ color: 'green', message: 'Entrega eliminada' });
    },
    onError: (error) => {
      notifications.show({ color: 'red', title: 'Error', message: getApiErrorMessage(error) });
    },
  });
}

export function useStartReview(submissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => startReview(submissionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...SUBMISSIONS_QUERY_KEY, submissionId] });
      qc.invalidateQueries({ queryKey: SUBMISSIONS_QUERY_KEY });
    },
  });
}

export function useReviewSubmission(submissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReviewSubmissionPayload) => reviewSubmission(submissionId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SUBMISSIONS_QUERY_KEY });
      qc.invalidateQueries({ queryKey: [...SUBMISSIONS_QUERY_KEY, submissionId] });
      notifications.show({ color: 'green', message: 'Revisión enviada correctamente' });
    },
    onError: (error) => {
      notifications.show({ color: 'red', title: 'Error', message: getApiErrorMessage(error) });
    },
  });
}

export function useRetryAi(submissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => retryAiEvaluation(submissionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...SUBMISSIONS_QUERY_KEY, submissionId] });
      notifications.show({ color: 'blue', message: 'Evaluación IA completada' });
    },
    onError: (error) => {
      notifications.show({ color: 'red', title: 'Error IA', message: getApiErrorMessage(error) });
    },
  });
}

export function useDownloadReport() {
  return useMutation({
    mutationFn: downloadSubmissionReport,
    onError: (error) => {
      notifications.show({ color: 'red', title: 'Error', message: getApiErrorMessage(error) });
    },
  });
}
