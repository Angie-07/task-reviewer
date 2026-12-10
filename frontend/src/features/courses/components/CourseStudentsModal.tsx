import { useState } from 'react';
import { Modal, Stack, Table, Text, TextInput, Skeleton, Center, Badge, Group } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { useCourse } from '@/features/courses/hooks/useCourses';
import { Course } from '@/types';

interface Props {
  readonly opened: boolean;
  readonly onClose: () => void;
  readonly course: Course | null;
}

/** Lista (solo lectura) de los estudiantes matriculados en un curso. */
export function CourseStudentsModal({ opened, onClose, course }: Props) {
  const { data, isLoading } = useCourse(opened ? course?.id ?? null : null);
  const [search, setSearch] = useState('');

  const students = data?.students.map((s) => s.student) ?? [];
  const term = search.trim().toLowerCase();
  const filtered = term
    ? students.filter((s) =>
      `${s.name} ${s.lastname} ${s.code ?? ''}`.toLowerCase().includes(term),
    )
    : students;

  return (
    <Modal
      opened={opened}
      onClose={() => {
        setSearch('');
        onClose();
      }}
      title={
        <Group gap="xs">
          <Text fw={600}>Estudiantes — {course?.name}</Text>
          {!isLoading && <Badge variant="light">{students.length}</Badge>}
        </Group>
      }
      size="lg"
    >
      <Stack gap="sm">
        {students.length > 5 && (
          <TextInput
            placeholder="Buscar por nombre o código"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
          />
        )}

        {isLoading && (
          <Stack gap="xs">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={`sk-${i}`} height={36} radius="sm" />
            ))}
          </Stack>
        )}

        {!isLoading && students.length === 0 && (
          <Center py="lg">
            <Text c="dimmed" size="sm">
              Este curso no tiene estudiantes asignados.
            </Text>
          </Center>
        )}

        {!isLoading && students.length > 0 && (
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={40}>#</Table.Th>
                <Table.Th>Apellidos</Table.Th>
                <Table.Th>Nombres</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filtered.map((s, i) => (
                <Table.Tr key={s.id}>
                  <Table.Td>{i + 1}</Table.Td>
                  <Table.Td>{s.lastname}</Table.Td>
                  <Table.Td>{s.name}</Table.Td>
                </Table.Tr>
              ))}
              {filtered.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text c="dimmed" size="sm" ta="center">
                      Sin resultados
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        )}
      </Stack>
    </Modal>
  );
}
