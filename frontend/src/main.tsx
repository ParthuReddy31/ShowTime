import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Box, CircularProgress, CssBaseline, ThemeProvider } from '@mui/material';
import { theme } from './theme';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ApiError } from './api/client';
import AppHeader from './components/AppHeader';
import DetailDialog from './components/DetailDialog';
import LoginPage from './pages/LoginPage';
import ProfilesPage from './pages/ProfilesPage';
import BrowsePage from './pages/BrowsePage';
import MyListPage from './pages/MyListPage';
import SearchPage from './pages/SearchPage';
import WatchPage from './pages/WatchPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      // Don't hammer the API retrying requests that will never succeed.
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

const Loading = () => <Box sx={{ height: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

function RequireSession({ children }: { children: ReactNode }) {
  const { token, booting } = useAuth();
  const location = useLocation();
  if (booting) return <Loading />;
  return token ? <>{children}</> : <Navigate to="/login" replace state={{ from: location }} />;
}

function RequireProfile() {
  const { profile, restoring } = useAuth();
  if (restoring) return <Loading />;
  if (!profile) return <Navigate to="/profiles" replace />;
  return (
    <>
      <AppHeader />
      <Outlet />
      <DetailDialog />
    </>
  );
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { token, booting } = useAuth();
  if (booting) return <Loading />;
  return token ? <Navigate to="/profiles" replace /> : <>{children}</>;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
      <Route path="/profiles" element={<RequireSession><ProfilesPage /></RequireSession>} />
      <Route element={<RequireSession><RequireProfile /></RequireSession>}>
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/browse/movie" element={<BrowsePage key="movie" mediaType="movie" />} />
        <Route path="/browse/tv" element={<BrowsePage key="tv" mediaType="tv" />} />
        <Route path="/my-list" element={<MyListPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/watch/:type/:id" element={<WatchPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/browse" replace />} />
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);
