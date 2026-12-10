import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Anchor,
  Badge,
  Breadcrumbs,
  Button,
  Center,
  Group,
  Skeleton,
  Stack,
  Table,
  Tabs,
  Text,
  Title,
} from '@mantine/core';
import { IconClipboardList, IconPlus, IconUsers } from '@tabler/icons-react';
import { useCourse } from '@/features/courses/hooks/useCourses';
import { useCourseHomeworks } from '@/features/homeworks/hooks/useHomeworks';
import { HomeworkFormModal } from '@/features/homeworks/components/HomeworkFormModal';
import { HomeworkStatus } from '@/types';

const statusColor: Record<HomeworkStatus, string> = {
  draft: 'gray',
  published: 'green',
  closed: 'red',
};

const statusLabel: Record<HomeworkStatus, string> = {
  draft: 'Borrador',
  published: 'Publicada',
  closed: 'Cerrada',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function CourseDetailPage() {
  const { courseId = '' } = useParams();
  const navigate = useNavigate();
  const { data: course, isLoading: loadingCourse } = useCourse(courseId);
  const { data: homeworks, isLoading: loadingHomeworks } = useCourseHomeworks(courseId);
  const [formOpen, setFormOpen] = useState(false);

  const students = course?.students.map((s) => s.student) ?? [];

  return (
    <Stack gap="lg">
      <Breadcrumbs>
        <Anchor size="sm" onClick={() => navigate('/teacher/courses')}>
          Mis cursos
        </Anchor>
        <Text size="sm">{course?.name ?? '…'}</Text>
      </Breadcrumbs>

      <Group justify="space-between">
        {loadingCourse ? <Skeleton h={28} w={240} /> : <Title order={3}>{course?.name}</Title>}
        <Button leftSection={<IconPlus size={16} />} onClick={() => setFormOpen(true)}>
          Nueva tarea
        </Button>
      </Group>

      <Tabs defaultValue="homeworks">
        <Tabs.List>
          <Tabs.Tab value="homeworks" leftSection={<IconClipboardList size={16} />}>
            Tareas ({homeworks?.length ?? 0})
          </Tabs.Tab>
          <Tabs.Tab value="students" leftSection={<IconUsers size={16} />}>
            Estudiantes ({students.length})
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="homeworks" pt="md">
          {loadingHomeworks && (
            <Stack gap="xs">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={`sk-${i}`} height={48} radius="sm" />
              ))}
            </Stack>
          )}
          {!loadingHomeworks && !homeworks?.length && (
            <Center py="xl">
              <Text c="dimmed" size="sm">Este curso aún no tiene tareas.</Text>
            </Center>
          )}
          {!loadingHomeworks && !!homeworks?.length && (
            <Table striped highlightOnHover withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Tarea</Table.Th>
                  <Table.Th>Inicio</Table.Th>
                  <Table.Th>Cierre</Table.Th>
                  <Table.Th>Estado</Table.Th>
                  <Table.Th>Entregas</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {homeworks.map((hw) => (
                  <Table.Tr
                    key={hw.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/teacher/courses/${courseId}/homeworks/${hw.id}`)}
                  >
                    <Table.Td fw={500}>{hw.name}</Table.Td>
                    <Table.Td>{formatDate(hw.startDate)}</Table.Td>
                    <Table.Td>{formatDate(hw.endDate)}</Table.Td>
                    <Table.Td>
                      <Badge color={statusColor[hw.status]} variant="light" size="sm">
                        {statusLabel[hw.status]}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{hw._count?.submissions ?? 0}</Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="students" pt="md">
          {!students.length ? (
            <Center py="xl">
              <Text c="dimmed" size="sm">
                No hay estudiantes matriculados. El administrador los asigna al curso.
              </Text>
            </Center>
          ) : (
            <Table striped withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Apellidos</Table.Th>
                  <Table.Th>Nombres</Table.Th>
                  <Table.Th>Código</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {students.map((s) => (
                  <Table.Tr key={s.id}>
                    <Table.Td>{s.lastname}</Table.Td>
                    <Table.Td>{s.name}</Table.Td>
                    <Table.Td>{s.code ?? '—'}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Tabs.Panel>
      </Tabs>

      <HomeworkFormModal
        opened={formOpen}
        onClose={() => setFormOpen(false)}
        defaultCourseId={courseId}
      />
    </Stack>
  );
}
