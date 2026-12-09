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
import { CatalogHomePage } from "./features/catalog/CatalogHomePage";
import {
  CatalogBrowsePage,
  CatalogSearchPage,
} from "./features/catalog/BrowsePages";
import { TitlePage } from "./features/catalog/TitlePage";
import { MyListPage } from "./features/catalog/MyListPage";
import { WatchPage } from "./features/player/WatchPage";
import { MediaType } from "@streamvault/shared";
import { ImportPage } from "./features/import/ImportPage";
import { LibraryPage } from "./features/files/LibraryPage";
import "./styles.css";
import { SiteConfigProvider } from "./features/settings/SiteConfigProvider";
import { siteConfigApi } from "./features/settings/api/siteConfigApi";
import { siteConfigKey } from "./features/settings/api/hooks";
import { applyTheme } from "./features/settings/ThemeProvider";
import { SettingsPage } from "./features/settings/SettingsPage";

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

async function renderApp(): Promise<void> {
  try {
    const config = await Promise.race([
      siteConfigApi.public(),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error("Site config timed out")), 2500),
      ),
    ]);
    queryClient.setQueryData(siteConfigKey, config);
    const saved = localStorage.getItem("streamvault.theme");
    const mode =
      saved === "dark" || saved === "light" || saved === "system"
        ? saved
        : config.groups.theme.defaultTheme;
    applyTheme(mode, config.groups.theme);
  } catch {
    /* The public site uses built-in defaults when configuration is unavailable. */
  }
  ReactDOM.createRoot(root!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <SiteConfigProvider>
              <Routes>
                <Route element={<AppShell />}>
                  <Route index element={<CatalogHomePage />} />
                  <Route
                    path="movies"
                    element={<CatalogBrowsePage type={MediaType.Movie} />}
                  />
                  <Route
                    path="series"
                    element={<CatalogBrowsePage type={MediaType.Series} />}
                  />
                  <Route path="search" element={<CatalogSearchPage />} />
                  <Route path="title/:slug" element={<TitlePage />} />
                  <Route path="watch/:slug" element={<WatchPage />} />
                  <Route path="my-list" element={<MyListPage />} />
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
                    path="admin/settings"
                    element={
                      <ProtectedRoute>
                        <SettingsPage />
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
            </SiteConfigProvider>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

void renderApp();
