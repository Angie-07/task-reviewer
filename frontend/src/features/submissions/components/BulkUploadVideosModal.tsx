import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Stack,
  Group,
  Text,
  Button,
  MultiSelect,
  NumberInput,
  ActionIcon,
  Paper,
  Progress,
  Alert,
  Badge,
  Tooltip,
  Center,
  ThemeIcon,
} from '@mantine/core';
import {
  IconUpload,
  IconTrash,
  IconVideoPlus,
  IconAlertCircle,
  IconUsers,
  IconVideo,
} from '@tabler/icons-react';
import {
  MAX_VIDEOS_PER_BATCH,
  MAX_VIDEO_SIZE_BYTES,
} from '@/features/submissions/api/submissions.api';
import { useBulkUploadSubmissions } from '@/features/submissions/hooks/useSubmissions';
import { formatClock, getApiErrorMessage } from '@/lib/utils';
import { StudentSummary } from '@/types';

interface Props {
  readonly opened: boolean;
  readonly onClose: () => void;
  readonly homeworkId: string;
  readonly homeworkName: string;
  /** Estudiantes matriculados en el curso. */
  readonly students: StudentSummary[];
  /** Estudiantes que ya tienen una entrega en esta tarea. */
  readonly takenStudentIds: Set<string>;
}

interface VideoRow {
  key: string;
  file: File;
  previewUrl: string;
  studentIds: string[];
  /** Código del video ingresado por el docente. */
  videoCode?: number;
  /** Duración en segundos, leída de los metadatos del video. */
  durationSeconds?: number;
  error?: string;
}

function formatSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function validDuration(value: number) {
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

/** Lee la duración de un video local sin reproducirlo. */
function readVideoDuration(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const done = (value: number | undefined) => {
      video.removeAttribute('src');
      video.load();
      resolve(value);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => done(validDuration(video.duration));
    video.onerror = () => done(undefined);
    video.src = url;
  });
}

function studentLabel(s: StudentSummary) {
  const name = `${s.lastname}, ${s.name}`;
  return s.code ? `${name} (${s.code})` : name;
}

/** Los errores del backend llegan como "Video N: ..."; se asignan a su fila. */
function splitServerErrors(error: unknown, rowCount: number) {
  const data = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  const messages = Array.isArray(data?.message) ? data.message : null;
  if (!messages) return { general: [getApiErrorMessage(error)], byRow: new Map<number, string[]>() };

  const byRow = new Map<number, string[]>();
  const general: string[] = [];
  for (const msg of messages) {
    const match = /^Video (\d+): (.*)$/.exec(msg);
    const index = match ? Number(match[1]) - 1 : -1;
    if (match && index >= 0 && index < rowCount) {
      byRow.set(index, [...(byRow.get(index) ?? []), match[2]]);
    } else {
      general.push(msg);
    }
  }
  return { general, byRow };
}

export function BulkUploadVideosModal({
  opened,
  onClose,
  homeworkId,
  homeworkName,
  students,
  takenStudentIds,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<VideoRow[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const uploadMutation = useBulkUploadSubmissions(homeworkId);
  const uploading = uploadMutation.isPending;

  // Liberar las URLs de vista previa al cerrar
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  useEffect(() => {
    if (opened) return;
    rowsRef.current.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    setRows([]);
    setFileErrors([]);
    setServerErrors([]);
    setProgress(0);
  }, [opened]);

  const selectedElsewhere = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => r.studentIds.forEach((id) => map.set(id, r.key)));
    return map;
  }, [rows]);

  const availableCount = students.filter(
    (s) => !takenStudentIds.has(s.id) && !selectedElsewhere.has(s.id),
  ).length;

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const errors: string[] = [];
    const accepted: VideoRow[] = [];
    let slots = MAX_VIDEOS_PER_BATCH - rows.length;

    for (const file of Array.from(list)) {
      if (!file.type.startsWith('video/')) {
        errors.push(`${file.name}: no es un archivo de video`);
      } else if (file.size > MAX_VIDEO_SIZE_BYTES) {
        errors.push(`${file.name}: pesa ${formatSize(file.size)} (máx. ${formatSize(MAX_VIDEO_SIZE_BYTES)})`);
      } else if (slots <= 0) {
        errors.push(`${file.name}: se alcanzó el máximo de ${MAX_VIDEOS_PER_BATCH} videos por tanda`);
      } else {
        slots--;
        accepted.push({
          key: crypto.randomUUID(),
          file,
          previewUrl: URL.createObjectURL(file),
          studentIds: [],
        });
      }
    }

    setRows((prev) => [...prev, ...accepted]);
    setFileErrors(errors);
    if (inputRef.current) inputRef.current.value = '';
  };

  const removeRow = (key: string) => {
    setRows((prev) => {
      const row = prev.find((r) => r.key === key);
      if (row) URL.revokeObjectURL(row.previewUrl);
      return prev.filter((r) => r.key !== key);
    });
  };

  const setRowStudents = (key: string, studentIds: string[]) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, studentIds, error: undefined } : r)));
  };

  const setRowCode = (key: string, value: string | number) => {
    const videoCode = typeof value === 'number' ? value : undefined;
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, videoCode, error: undefined } : r)));
  };

  const duplicatedCodes = useMemo(() => {
    const counts = new Map<number, number>();
    rows.forEach((r) => {
      if (r.videoCode !== undefined) counts.set(r.videoCode, (counts.get(r.videoCode) ?? 0) + 1);
    });
    return new Set([...counts].filter(([, n]) => n > 1).map(([code]) => code));
  }, [rows]);

  const setRowDuration = (key: string, value: number) => {
    const durationSeconds = validDuration(value);
    if (durationSeconds === undefined) return;
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, durationSeconds } : r)));
  };

  const optionsFor = (row: VideoRow) =>
    students
      .filter((s) => !takenStudentIds.has(s.id))
      .map((s) => {
        const owner = selectedElsewhere.get(s.id);
        return {
          value: s.id,
          label: studentLabel(s),
          disabled: !!owner && owner !== row.key,
        };
      });

  const canSubmit =
    rows.length > 0 &&
    rows.every((r) => r.studentIds.length > 0) &&
    duplicatedCodes.size === 0 &&
    !uploading;

  const handleSubmit = async () => {
    setServerErrors([]);
    setProgress(0);
    // Normalmente ya se leyó en la vista previa; si no, se lee ahora
    const durations = await Promise.all(
      rows.map((r) => r.durationSeconds ?? readVideoDuration(r.previewUrl)),
    );
    uploadMutation.mutate(
      {
        items: rows.map((r, i) => ({
          file: r.file,
          studentIds: r.studentIds,
          videoCode: r.videoCode,
          durationSeconds: durations[i],
        })),
        onProgress: setProgress,
      },
      {
        onSuccess: onClose,
        onError: (error) => {
          const { general, byRow } = splitServerErrors(error, rows.length);
          setServerErrors(general);
          setRows((prev) => prev.map((r, i) => ({ ...r, error: byRow.get(i)?.join(' · ') })));
        },
      },
    );
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      closeOnClickOutside={!uploading}
      closeOnEscape={!uploading}
      withCloseButton={!uploading}
      title={
        <Stack gap={0}>
          <Text fw={600}>Subir videos</Text>
          <Text size="xs" c="dimmed">{homeworkName}</Text>
        </Stack>
      }
      size="xl"
    >
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          Sube hasta {MAX_VIDEOS_PER_BATCH} videos por tanda (máx. {formatSize(MAX_VIDEO_SIZE_BYTES)} c/u)
          y etiqueta en cada uno a los estudiantes que aparecen. Si etiquetas a varios, será una entrega
          grupal. Cada estudiante solo puede tener una entrega por tarea.
        </Text>

        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          multiple
          hidden
          onChange={(e) => addFiles(e.target.files)}
        />

        {rows.length === 0 ? (
          <Paper
            withBorder
            radius="md"
            p="xl"
            style={{ borderStyle: 'dashed', cursor: 'pointer' }}
            onClick={() => inputRef.current?.click()}
          >
            <Center>
              <Stack align="center" gap="xs">
                <ThemeIcon size={48} radius="xl" variant="light">
                  <IconVideoPlus size={26} />
                </ThemeIcon>
                <Text fw={500}>Seleccionar videos</Text>
                <Text size="xs" c="dimmed">
                  {availableCount} estudiante(s) sin entrega en esta tarea
                </Text>
              </Stack>
            </Center>
          </Paper>
        ) : (
          <Stack gap="xs">
            {rows.map((row, index) => (
              <Paper key={row.key} withBorder radius="md" p="sm">
                <Group align="flex-start" wrap="nowrap" gap="sm">
                  <video
                    src={row.previewUrl}
                    preload="metadata"
                    controls
                    muted
                    onLoadedMetadata={(e) => setRowDuration(row.key, e.currentTarget.duration)}
                    style={{ width: 160, height: 90, borderRadius: 6, background: '#000', flexShrink: 0 }}
                  />
                  <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
                    <Group justify="space-between" wrap="nowrap">
                      <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
                        <IconVideo size={14} style={{ flexShrink: 0 }} />
                        <Text size="sm" fw={500} truncate>
                          {index + 1}. {row.file.name}
                        </Text>
                        <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                          {formatSize(row.file.size)}
                          {row.durationSeconds !== undefined && ` · ${formatClock(row.durationSeconds)}`}
                        </Text>
                        {row.studentIds.length > 1 && (
                          <Badge size="xs" color="teal" variant="light" leftSection={<IconUsers size={10} />}>
                            Grupal
                          </Badge>
                        )}
                      </Group>
                      <Tooltip label="Quitar video">
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          disabled={uploading}
                          onClick={() => removeRow(row.key)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                    <Group align="flex-start" gap="xs" wrap="nowrap">
                      <NumberInput
                        placeholder="Código"
                        aria-label="Código de video"
                        value={row.videoCode ?? ''}
                        onChange={(v) => setRowCode(row.key, v)}
                        min={1}
                        max={2_147_483_647}
                        allowDecimal={false}
                        allowNegative={false}
                        hideControls
                        disabled={uploading}
                        error={
                          row.videoCode !== undefined && duplicatedCodes.has(row.videoCode)
                            ? 'Código repetido'
                            : undefined
                        }
                        w={110}
                        style={{ flexShrink: 0 }}
                      />
                      <MultiSelect
                        placeholder={row.studentIds.length ? undefined : 'Etiquetar estudiantes'}
                        data={optionsFor(row)}
                        value={row.studentIds}
                        onChange={(ids) => setRowStudents(row.key, ids)}
                        searchable
                        clearable
                        disabled={uploading}
                        nothingFoundMessage="Sin estudiantes disponibles"
                        error={row.error}
                        style={{ flex: 1, minWidth: 0 }}
                      />
                    </Group>
                  </Stack>
                </Group>
              </Paper>
            ))}

            {rows.length < MAX_VIDEOS_PER_BATCH && (
              <Button
                variant="subtle"
                leftSection={<IconVideoPlus size={16} />}
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                style={{ alignSelf: 'flex-start' }}
              >
                Agregar más videos ({rows.length}/{MAX_VIDEOS_PER_BATCH})
              </Button>
            )}
          </Stack>
        )}

        {fileErrors.length > 0 && (
          <Alert color="yellow" icon={<IconAlertCircle size={16} />} title="Algunos archivos no se agregaron">
            {fileErrors.map((e) => (
              <Text key={e} size="sm">{e}</Text>
            ))}
          </Alert>
        )}

        {serverErrors.length > 0 && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} title="No se pudo subir la tanda">
            {serverErrors.map((e) => (
              <Text key={e} size="sm">{e}</Text>
            ))}
          </Alert>
        )}

        {uploading && (
          <Stack gap={4}>
            <Progress value={progress} animated striped />
            <Text size="xs" c="dimmed" ta="center">
              {progress < 100
                ? `Subiendo videos… ${progress}% — no cierres esta ventana`
                : 'Registrando entregas…'}
            </Text>
          </Stack>
        )}

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} disabled={uploading}>
            Cancelar
          </Button>
          <Button
            leftSection={<IconUpload size={16} />}
            onClick={handleSubmit}
            disabled={!canSubmit}
            loading={uploading}
          >
            Subir {rows.length > 0 ? `${rows.length} video(s)` : 'videos'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
