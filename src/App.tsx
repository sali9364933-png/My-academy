import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingAiHelper } from './components/FloatingAiHelper';
import { HelicopterBanner } from './components/HelicopterBanner';
import { ProtectedRoute } from './components/ProtectedRoute';
import { VisitTracker } from './components/VisitTracker';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AdminLayout } from './layouts/AdminLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { StudentLayout } from './layouts/StudentLayout';
import { AdminAdmissionsPage } from './pages/admin/AdminAdmissionsPage';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminBatchesPage } from './pages/admin/AdminBatchesPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminHomeworkPage } from './pages/admin/AdminHomeworkPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminRoutinesPage } from './pages/admin/AdminRoutinesPage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { AdminVisitorsPage } from './pages/admin/AdminVisitorsPage';
import { HomePage } from './pages/public/HomePage';
import { PublicNoticesPage } from './pages/public/PublicNoticesPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudentHomeworkPage } from './pages/student/StudentHomeworkPage';
import { StudentLoginPage } from './pages/student/StudentLoginPage';
import { StudentNoticesPage } from './pages/student/StudentNoticesPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentRoutinePage } from './pages/student/StudentRoutinePage';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <VisitTracker />
            <HelicopterBanner />
            <FloatingAiHelper />
            <Routes>
              {/* Public Website */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/notices" element={<PublicNoticesPage />} />
              </Route>

              {/* Student Authentication & Protected Panel */}
              <Route path="/student/login" element={<StudentLoginPage />} />
              <Route
                path="/student"
                element={
                  <ProtectedRoute requiredRole="student">
                    <StudentLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/student/dashboard" replace />} />
                <Route path="dashboard" element={<StudentDashboardPage />} />
                <Route path="routine" element={<StudentRoutinePage />} />
                <Route path="homework" element={<StudentHomeworkPage />} />
                <Route path="notices" element={<StudentNoticesPage />} />
                <Route path="profile" element={<StudentProfilePage />} />
              </Route>

              {/* Teacher / Admin Authentication & Protected Panel */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <AdminLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboardPage />} />
                <Route path="admissions" element={<AdminAdmissionsPage />} />
                <Route path="students" element={<AdminStudentsPage />} />
                <Route path="batches" element={<AdminBatchesPage />} />
                <Route path="routines" element={<AdminRoutinesPage />} />
                <Route path="homework" element={<AdminHomeworkPage />} />
                <Route path="announcements" element={<AdminAnnouncementsPage />} />
                <Route path="notices" element={<AdminAnnouncementsPage />} />
                <Route path="visitors" element={<AdminVisitorsPage />} />
              </Route>

              {/* Catch-all fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
