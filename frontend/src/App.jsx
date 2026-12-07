import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './components/AuthProvider';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/AppLayout';
import { initOfflineSync } from './lib/offline';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import ChannelsPage from './pages/ChannelsPage';
import PipelinePage from './pages/PipelinePage';
import CalendarPage from './pages/CalendarPage';
import DashboardPage from './pages/DashboardPage';
import GamificationPage from './pages/GamificationPage';
import ImportPage from './pages/ImportPage';
import AssistantPage from './pages/AssistantPage';
import ExportPage from './pages/ExportPage';
import WeeklyReportPage from './pages/WeeklyReportPage';
import UserAdminPage from './pages/UserAdminPage';
import RvcPage from './pages/RvcPage';
import CaesTrackingPage from './pages/CaesTrackingPage';

initOfflineSync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      gcTime: 1000 * 60 * 10,
      retry: 2,
      refetchOnWindowFocus: true,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/home" element={<HomePage />} />
              <Route path="/channels" element={<ChannelsPage />} />
              <Route path="/pipeline" element={<PipelinePage />} />
              <Route path="/ranking" element={<GamificationPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/import" element={<ImportPage />} />
              <Route path="/assistant" element={<AssistantPage />} />
              <Route path="/export" element={<ExportPage />} />
              <Route path="/report" element={<WeeklyReportPage />} />
              <Route path="/rvc" element={<RvcPage />} />
              <Route path="/seguimiento-caes" element={<CaesTrackingPage />} />
            </Route>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute requireManager>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
            </Route>
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute requireDirector>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<UserAdminPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
