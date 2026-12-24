import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { theme } from './theme.ts';
import { queryClient } from './lib/queryClient.ts';
import { refreshSession } from './lib/api.ts';
import { useAuth } from './store/auth.ts';
import { AppShell } from './components/shell/AppShell.tsx';
import { ErrorBoundary, FullScreenLoader, PageSkeleton } from './components/kit/feedback.tsx';
import { Toaster } from './components/kit/toast.tsx';
import { LAZY_PAGES, ROUTES } from './routes.ts';

const LoginPage = lazy(() => import('./pages/LoginPage.tsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.tsx'));

/** Restore the session from the httpOnly refresh cookie on boot; keep the access token fresh. */
function useSessionKeeper() {
  const status = useAuth((s) => s.status);
  const expiresAt = useAuth((s) => s.expiresAt);

  useEffect(() => {
    void refreshSession();
  }, []);

  useEffect(() => {
    if (status !== 'authed' || !expiresAt) return;
    const expMs = expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
    const delay = Math.max(5_000, expMs - Date.now() - 60_000); // refresh 1 min before expiry
    const t = setTimeout(() => void refreshSession(), delay);
    return () => clearTimeout(t);
  }, [status, expiresAt]);

  useEffect(() => {
    if (status === 'anon') queryClient.clear(); // never leak a previous session's cache
  }, [status]);
}

function RequireAuth({ children }: { children: ReactNode }) {
  const status = useAuth((s) => s.status);
  const location = useLocation();
  if (status === 'booting') return <FullScreenLoader />;
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function AppRoutes() {
  useSessionKeeper();
  const status = useAuth((s) => s.status);
  const location = useLocation();

  return (
    <Routes>
      <Route
        path="/login"
        element={
          status === 'booting' ? (
            <FullScreenLoader />
          ) : status === 'authed' ? (
            <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />
          ) : (
            <Suspense fallback={<FullScreenLoader />}>
              <LoginPage />
            </Suspense>
          )
        }
      />
      {/* Old paths from earlier builds */}
      <Route path="/funnel" element={<Navigate to="/bids" replace />} />
      <Route path="/crm" element={<Navigate to={`/clients${location.search}`} replace />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        {ROUTES.map((r) => {
          const Page = LAZY_PAGES[r.key];
          return (
            <Route
              key={r.key}
              path={r.path}
              element={
                <ErrorBoundary resetKey={location.pathname}>
                  <Suspense fallback={<PageSkeleton kpis={r.key === 'portfolio' || r.key === 'settings' ? 0 : 4} />}>
                    <Page />
                  </Suspense>
                </ErrorBoundary>
              }
            />
          );
        })}
        <Route
          path="*"
          element={
            <Suspense fallback={null}>
              <NotFoundPage />
            </Suspense>
          }
        />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider theme={theme} defaultMode="light">
      <CssBaseline enableColorScheme />
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
