import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom';
import { AppLayout } from '@/components/shared/AppLayout';
import { ProtectedRoute } from '@/components/shared/ProtectedRoute';
import { LoginPage } from '@/features/auth/pages/LoginPage';

// Admin
import { UsersPage } from '@/features/users/pages/UsersPage';
import { CoursesPage } from '@/features/courses/pages/CoursesPage';
import { AnalyticsPage } from '@/features/analytics/pages/AnalyticsPage';

// Teacher
import { RubricsPage } from '@/features/rubrics/pages/RubricsPage';
import { HomeworksPage } from '@/features/homeworks/pages/HomeworksPage';
import { CourseDetailPage } from '@/features/courses/pages/CourseDetailPage';
import { HomeworkDetailPage } from '@/features/homeworks/pages/HomeworkDetailPage';

const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/admin',
    element: (
      <ProtectedRoute allowedRoles={['admin']}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="users" replace /> },
      { path: 'users', element: <UsersPage /> },
      { path: 'courses', element: <CoursesPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
    ],
  },
  {
    path: '/teacher',
    element: (
      <ProtectedRoute allowedRoles={['teacher']}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="courses" replace /> },
      { path: 'courses', element: <CoursesPage /> },
      { path: 'courses/:courseId', element: <CourseDetailPage /> },
      { path: 'courses/:courseId/homeworks/:homeworkId', element: <HomeworkDetailPage /> },
      { path: 'rubrics', element: <RubricsPage /> },
      { path: 'homeworks', element: <HomeworksPage /> },
    ],
  },
  {
    path: '/',
    element: <Navigate to="/login" replace />,
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
