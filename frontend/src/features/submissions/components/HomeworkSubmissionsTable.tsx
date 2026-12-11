import { useState } from 'react';
import {
  Stack,
  Text,
  Badge,
  Group,
  Anchor,
  Skeleton,
  Tooltip,
  Button,
  Table,
  Center,
  ActionIcon,
  Loader,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import {
  IconVideo,
  IconCheck,
  IconClock,
  IconEdit,
  IconRobot,
  IconTrash,
  IconAlertTriangle,
  IconUsers,
  IconFileTypePdf,
} from '@tabler/icons-react';
import { useDeleteSubmission, useDownloadReport } from '@/features/submissions/hooks/useSubmissions';
import { ReviewSubmissionModal } from './ReviewSubmissionModal';
import { Submission } from '@/types';
import { formatClock } from '@/lib/utils';

interface Props {
  readonly submissions: Submission[] | undefined;
  readonly isLoading: boolean;
}

const levelColor: Record<string, string> = {
  AD: 'violet',
  A: 'blue',
  B: 'yellow',
  C: 'red',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function StatusBadge({ sub }: { readonly sub: Submission }) {
  if (sub.status === 'processing')
    return (
      <Tooltip label="Difuminando rostros y guardando el video">
        <Badge color="gray" variant="light" size="sm" leftSection={<Loader size={8} color="gray" />}>
          Procesando video
        </Badge>
      </Tooltip>
    );
  if (sub.status === 'failed')
    return (
      <Tooltip label={sub.processingError ?? 'Error al procesar el video'} multiline w={260}>
        <Badge color="red" variant="light" size="sm" leftSection={<IconAlertTriangle size={10} />}>
          Error
        </Badge>
      </Tooltip>
    );
  if (sub.teacherReviewed)
    return (
      <Badge color="green" variant="light" size="sm" leftSection={<IconCheck size={10} />}>
        Revisado
      </Badge>
    );
  if (sub.aiEvaluatedAt)
    return (
      <Tooltip label={`Evaluado por IA: ${new Date(sub.aiEvaluatedAt).toLocaleString('es-PE')}`}>
        <Badge color="blue" variant="light" size="sm" leftSection={<IconRobot size={10} />}>
          IA lista
        </Badge>
      </Tooltip>
    );
  return (
    <Badge color="orange" variant="light" size="sm" leftSection={<IconClock size={10} />}>
      Evaluando con IA
    </Badge>
  );
}

export function HomeworkSubmissionsTable({ submissions, isLoading }: Props) {
  const [reviewId, setReviewId] = useState<string | null>(null);
  const deleteMutation = useDeleteSubmission();
  const downloadReport = useDownloadReport();

  const confirmDelete = (sub: Submission) => {
    const names = sub.students.map((s) => `${s.student.name} ${s.student.lastname}`).join(', ');
    modals.openConfirmModal({
      title: 'Eliminar entrega',
      centered: true,
      children: (
        <Text size="sm">
          ¿Eliminar la entrega de <strong>{names}</strong>? Sus estudiantes quedarán libres para
          etiquetarse en un nuevo video.
        </Text>
      ),
      labels: { confirm: 'Eliminar', cancel: 'Cancelar' },
      confirmProps: { color: 'red' },
      onConfirm: () => deleteMutation.mutate(sub.id),
    });
  };

  if (isLoading)
    return (
      <Stack gap="xs">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={`sk-${i}`} height={48} radius="sm" />
        ))}
      </Stack>
    );

  if (!submissions?.length)
    return (
      <Center py="xl">
        <Text c="dimmed" size="sm">
          Aún no hay entregas. Usa “Subir videos” para cargar los videos de tus estudiantes.
        </Text>
      </Center>
    );

  return (
    <>
      <Table striped highlightOnHover withTableBorder withColumnBorders>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Código</Table.Th>
            <Table.Th>Estudiantes</Table.Th>
            <Table.Th>Video</Table.Th>
            <Table.Th>Subido</Table.Th>
            <Table.Th>Estado</Table.Th>
            <Table.Th>Niveles</Table.Th>
            <Table.Th>Tiempo de revisión</Table.Th>
            <Table.Th w={200}>Acciones</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {submissions.map((sub) => (
            <Table.Tr key={sub.id}>
              <Table.Td>
                <Text size="sm" c={sub.videoCode == null ? 'dimmed' : undefined}>
                  {sub.videoCode ?? '—'}
                </Text>
              </Table.Td>
              <Table.Td>
                <Group gap={4}>
                  {sub.students.length > 1 && (
                    <Tooltip label="Video grupal">
                      <IconUsers size={14} color="var(--mantine-color-teal-6)" />
                    </Tooltip>
                  )}
                  {sub.students.map((s) => (
                    <Badge key={s.id} variant="light" color="gray" size="sm" tt="none">
                      {s.student.name} {s.student.lastname}
                    </Badge>
                  ))}
                </Group>
              </Table.Td>
              <Table.Td>
                {sub.videoUrl ? (
                  <Anchor href={sub.videoUrl} target="_blank" size="sm">
                    <Group gap={4}>
                      <IconVideo size={14} />
                      Ver
                      {sub.videoDurationSeconds != null && (
                        <Text span size="xs" c="dimmed">({formatClock(sub.videoDurationSeconds)})</Text>
                      )}
                    </Group>
                  </Anchor>
                ) : (
                  <Text size="sm" c="dimmed">—</Text>
                )}
              </Table.Td>
              <Table.Td>
                <Text size="sm">{formatDate(sub.submittedAt)}</Text>
              </Table.Td>
              <Table.Td>
                <StatusBadge sub={sub} />
              </Table.Td>
              <Table.Td>
                {sub.teacherReviewed && sub.evaluations && sub.evaluations.length > 0 ? (
                  <Group gap={4}>
                    {sub.evaluations.map((ev) => (
                      <Tooltip key={ev.id} label={ev.criterion?.name ?? ''}>
                        <Badge color={levelColor[ev.finalLevel]} variant="filled" size="sm">
                          {ev.finalLevel}
                        </Badge>
                      </Tooltip>
                    ))}
                  </Group>
                ) : (
                  <Text size="sm" c="dimmed">—</Text>
                )}
              </Table.Td>
              <Table.Td>
                {sub.teacherReviewed && sub.reviewDurationSeconds != null ? (
                  <Text size="sm">{formatClock(sub.reviewDurationSeconds)}</Text>
                ) : (
                  <Text size="sm" c="dimmed">—</Text>
                )}
              </Table.Td>
              <Table.Td>
                <Group gap="xs" wrap="nowrap">
                  <Button
                    size="xs"
                    variant="light"
                    color={sub.teacherReviewed ? 'gray' : 'blue'}
                    leftSection={<IconEdit size={14} />}
                    disabled={sub.status !== 'ready'}
                    onClick={() => setReviewId(sub.id)}
                  >
                    {sub.teacherReviewed ? 'Ver/Editar' : 'Revisar'}
                  </Button>
                  <Tooltip
                    label={
                      sub.teacherReviewed
                        ? 'Descargar informe PDF para el estudiante'
                        : 'Disponible al publicar la nota'
                    }
                  >
                    <ActionIcon
                      variant="subtle"
                      color="teal"
                      disabled={!sub.teacherReviewed}
                      onClick={() => downloadReport.mutate(sub.id)}
                      loading={downloadReport.isPending && downloadReport.variables === sub.id}
                    >
                      <IconFileTypePdf size={16} />
                    </ActionIcon>
                  </Tooltip>
                  <Tooltip label="Eliminar entrega">
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => confirmDelete(sub)}
                      loading={deleteMutation.isPending && deleteMutation.variables === sub.id}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Tooltip>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <ReviewSubmissionModal
        submissionId={reviewId}
        opened={!!reviewId}
        onClose={() => setReviewId(null)}
      />
    </>
  );
}
