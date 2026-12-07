import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./i18n";
import { AppShell } from "./components/AppShell";
import { NotFoundPage } from "./components/NotFoundPage";
import { AdminPage } from "./features/admin/AdminPage";
import { AuthProvider } from "./features/auth/AuthProvider";
import { LoginPage } from "./features/auth/LoginPage";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { RegisterPage } from "./features/auth/RegisterPage";
import { HomePage } from "./features/home/HomePage";
import { ImportPage } from "./features/import/ImportPage";
import { LibraryPage } from "./features/files/LibraryPage";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: 0 },
  },
});
const MediaListPage = React.lazy(async () => ({
  default: (await import("./features/admin/MediaListPage")).MediaListPage,
}));
const MediaEditorPage = React.lazy(async () => ({
  default: (await import("./features/admin/MediaEditorPage")).MediaEditorPage,
}));
function MediaRouteLoading() {
  const { t } = useTranslation("admin");
  return (
    <main className="mx-auto max-w-7xl px-6 py-14 text-zinc-400">
      {t("media.loading")}
    </main>
  );
}
const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element is missing");
}

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route
                path="admin/*"
                element={
                  <ProtectedRoute>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/import"
                element={
                  <ProtectedRoute>
                    <ImportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/library"
                element={
                  <ProtectedRoute>
                    <LibraryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/media"
                element={
                  <ProtectedRoute>
                    <React.Suspense fallback={<MediaRouteLoading />}>
                      <MediaListPage />
                    </React.Suspense>
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/media/:id"
                element={
                  <ProtectedRoute>
                    <React.Suspense fallback={<MediaRouteLoading />}>
                      <MediaEditorPage />
                    </React.Suspense>
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
