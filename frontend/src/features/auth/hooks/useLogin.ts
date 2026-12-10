import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { login } from '@/features/auth/api/auth.api';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { getApiErrorMessage } from '@/lib/utils';

export function useLogin() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: login,
    onSuccess: (data) => {
      setAuth(data.user, data.accessToken, data.refreshToken);
      navigate(data.user.role.name === 'admin' ? '/admin/users' : '/teacher/courses');
    },
    onError: (error) => {
      notifications.show({
        color: 'red',
        title: 'Error al iniciar sesión',
        message: getApiErrorMessage(error),
      });
    },
  });
}
