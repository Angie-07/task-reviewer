import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/store/auth.store';

interface Props {
  readonly children: React.ReactNode;
  readonly allowedRoles?: Array<'admin' | 'teacher'>;
}

export function ProtectedRoute({ children, allowedRoles }: Props) {
  const { isAuthenticated, user } = useAuthStore();

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  if (allowedRoles && user && !allowedRoles.includes(user.role.name as 'admin' | 'teacher')) {
    if (user.role.name === 'admin') return <Navigate to="/admin/users" replace />;
    if (user.role.name === 'teacher') return <Navigate to="/teacher/courses" replace />;
    // Los estudiantes ya no inician sesión
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
