import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Anchor,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Group,
  Progress,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconUpload } from '@tabler/icons-react';
import { useCourse } from '@/features/courses/hooks/useCourses';
import { useHomework } from '@/features/homeworks/hooks/useHomeworks';
import { useSubmissionsByHomework } from '@/features/submissions/hooks/useSubmissions';
import { HomeworkSubmissionsTable } from '@/features/submissions/components/HomeworkSubmissionsTable';
import { BulkUploadVideosModal } from '@/features/submissions/components/BulkUploadVideosModal';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function HomeworkDetailPage() {
  const { courseId = '', homeworkId = '' } = useParams();
  const navigate = useNavigate();
  const { data: course } = useCourse(courseId);
  const { data: homework, isLoading: loadingHomework } = useHomework(homeworkId);
  const { data: submissions, isLoading: loadingSubmissions } = useSubmissionsByHomework(homeworkId);
  const [uploadOpen, setUploadOpen] = useState(false);

  const students = useMemo(() => course?.students.map((s) => s.student) ?? [], [course]);

  const takenStudentIds = useMemo(
    () => new Set(submissions?.flatMap((s) => s.students.map((st) => st.studentId)) ?? []),
    [submissions],
  );

  const withoutSubmission = students.filter((s) => !takenStudentIds.has(s.id));
  const submittedCount = students.length - withoutSubmission.length;

  return (
    <Stack gap="lg">
      <Breadcrumbs>
        <Anchor size="sm" onClick={() => navigate('/teacher/courses')}>
          Mis cursos
        </Anchor>
        <Anchor size="sm" onClick={() => navigate(`/teacher/courses/${courseId}`)}>
          {course?.name ?? '…'}
        </Anchor>
        <Text size="sm">{homework?.name ?? '…'}</Text>
      </Breadcrumbs>

      <Group justify="space-between" align="flex-start">
        {loadingHomework || !homework ? (
          <Skeleton h={48} w={320} />
        ) : (
          <Stack gap={4}>
            <Title order={3}>{homework.name}</Title>
            <Text size="sm" c="dimmed">
              {formatDate(homework.startDate)} – {formatDate(homework.endDate)} · Rúbrica:{' '}
              {homework.rubric?.name ?? '—'}
            </Text>
          </Stack>
        )}
        <Button
          leftSection={<IconUpload size={16} />}
          onClick={() => setUploadOpen(true)}
          disabled={!homework || withoutSubmission.length === 0}
        >
          Subir videos
        </Button>
      </Group>

      {homework?.description && (
        <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
          {homework.description}
        </Text>
      )}

      <Card withBorder radius="md" padding="md">
        <Stack gap="xs">
          <Group justify="space-between">
            <Text fw={500} size="sm">
              {submittedCount} / {students.length} estudiantes con entrega
            </Text>
            <Text size="xs" c="dimmed">
              {submissions?.length ?? 0} video(s)
            </Text>
          </Group>
          <Progress value={students.length ? (submittedCount * 100) / students.length : 0} />
          {withoutSubmission.length > 0 && (
            <Group gap={4} mt={4}>
              <Text size="xs" c="dimmed" mr={4}>
                Sin entrega:
              </Text>
              {withoutSubmission.map((s) => (
                <Badge key={s.id} variant="outline" color="gray" size="sm" tt="none">
                  {s.name} {s.lastname}
                </Badge>
              ))}
            </Group>
          )}
        </Stack>
      </Card>

      <HomeworkSubmissionsTable submissions={submissions} isLoading={loadingSubmissions} />

      {homework && (
        <BulkUploadVideosModal
          opened={uploadOpen}
          onClose={() => setUploadOpen(false)}
          homeworkId={homework.id}
          homeworkName={homework.name}
          students={students}
          takenStudentIds={takenStudentIds}
        />
      )}
    </Stack>
  );
}
