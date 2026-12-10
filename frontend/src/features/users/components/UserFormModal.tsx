import { useEffect } from 'react';
import { Modal, TextInput, PasswordInput, Select, Button, Stack } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useRoles, useCreateUser, useUpdateUser } from '@/features/users/hooks/useUsers';
import { User } from '@/types';

interface Props {
  readonly opened: boolean;
  readonly onClose: () => void;
  readonly editUser?: User | null;
}

export function UserFormModal({ opened, onClose, editUser }: Props) {
  const { data: roles } = useRoles();
  const createMutation = useCreateUser();
  const updateMutation = useUpdateUser();

  const isEdit = !!editUser;
  const isPending = createMutation.isPending || updateMutation.isPending;

  const roleNameById = (id: string) => roles?.find((r) => r.id === id)?.name;
  const wasStudent = editUser?.role.name === 'student';

  const form = useForm({
    initialValues: {
      name: '',
      lastname: '',
      email: '',
      password: '',
      code: '',
      roleId: '',
    },
    validate: {
      name: (v) => (v.trim() ? null : 'Requerido'),
      lastname: (v) => (v.trim() ? null : 'Requerido'),
      // Los estudiantes no inician sesión: no tienen correo ni contraseña
      email: (v, values) =>
        roleNameById(values.roleId) === 'student' || /^\S+@\S+/.test(v) ? null : 'Email inválido',
      password: (v, values) => {
        if (roleNameById(values.roleId) === 'student') return null;
        const required = !isEdit || wasStudent;
        if (required || v) return v.length < 6 ? 'Mínimo 6 caracteres' : null;
        return null;
      },
      roleId: (v) => (v ? null : 'Selecciona un rol'),
    },
  });

  const isStudent = roleNameById(form.values.roleId) === 'student';

  useEffect(() => {
    if (editUser) {
      form.setValues({
        name: editUser.name,
        lastname: editUser.lastname,
        email: editUser.email ?? '',
        password: '',
        code: editUser.code ?? '',
        roleId: editUser.role.id,
      });
    } else {
      form.reset();
    }
  }, [editUser, opened]);

  const roleDisplayName: Record<string, string> = { admin: 'Admin', teacher: 'Docente', student: 'Estudiante' };
  const roleOptions =
    roles?.map((r) => ({ value: r.id, label: roleDisplayName[r.name] ?? r.name })) ?? [];

  const handleSubmit = (values: typeof form.values) => {
    if (isEdit) {
      const payload: Record<string, string> = {};
      if (values.name !== editUser!.name) payload.name = values.name;
      if (values.lastname !== editUser!.lastname) payload.lastname = values.lastname;
      if (values.roleId !== editUser!.role.id) payload.roleId = values.roleId;
      if (isStudent) {
        if (values.code !== (editUser!.code ?? '')) payload.code = values.code;
      } else {
        if (values.email !== (editUser!.email ?? '')) payload.email = values.email;
        if (values.password) payload.password = values.password;
      }
      updateMutation.mutate(
        { id: editUser!.id, payload },
        { onSuccess: onClose },
      );
    } else {
      const { email, password, code, ...base } = values;
      const payload = isStudent
        ? { ...base, ...(code.trim() ? { code: code.trim() } : {}) }
        : { ...base, email, password };
      createMutation.mutate(payload, { onSuccess: onClose });
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEdit ? 'Editar usuario' : 'Nuevo usuario'}
      centered
    >
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="sm">
          <TextInput label="Nombre" placeholder="Juan" {...form.getInputProps('name')} />
          <TextInput label="Apellido" placeholder="Pérez" {...form.getInputProps('lastname')} />
          <Select
            label="Rol"
            placeholder="Seleccionar rol"
            data={roleOptions}
            {...form.getInputProps('roleId')}
          />
          {isStudent ? (
            <TextInput
              label="Código de estudiante (opcional)"
              placeholder="2024-001"
              description="Los estudiantes no inician sesión; el docente sube y etiqueta sus videos."
              {...form.getInputProps('code')}
            />
          ) : (
            <>
              <TextInput label="Correo" placeholder="correo@ejemplo.com" {...form.getInputProps('email')} />
              <PasswordInput
                label={isEdit && !wasStudent ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña'}
                placeholder="••••••••"
                {...form.getInputProps('password')}
              />
            </>
          )}
          <Button type="submit" loading={isPending} mt="xs">
            {isEdit ? 'Guardar cambios' : 'Crear usuario'}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}
