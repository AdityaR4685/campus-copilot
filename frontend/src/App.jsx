import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppLayout } from './components/AppLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { SkeletonCard, SkeletonList } from './components/Skeleton.jsx';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage }))
);
const ChatPage = lazy(() =>
  import('./pages/ChatPage.jsx').then((m) => ({ default: m.ChatPage }))
);
const DocumentsPage = lazy(() =>
  import('./pages/DocumentsPage.jsx').then((m) => ({ default: m.DocumentsPage }))
);
const QuizzesPage = lazy(() =>
  import('./pages/QuizzesPage.jsx').then((m) => ({ default: m.QuizzesPage }))
);
const SummariesPage = lazy(() =>
  import('./pages/SummariesPage.jsx').then((m) => ({ default: m.SummariesPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage.jsx').then((m) => ({ default: m.HistoryPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage.jsx').then((m) => ({ default: m.SettingsPage }))
);

function RouteFallback() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonList rows={3} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route
                  path="/dashboard"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <DashboardPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/chat"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <ChatPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/documents"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <DocumentsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/quizzes"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <QuizzesPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/summaries"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <SummariesPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/history"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <HistoryPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <SettingsPage />
                    </Suspense>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
