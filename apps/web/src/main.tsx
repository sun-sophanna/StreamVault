import React from "react";
import ReactDOM from "react-dom/client";
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./i18n";
import { AppShell } from "./components/AppShell";
import { NotFoundPage } from "./components/NotFoundPage";
import { AuthProvider } from "./features/auth/AuthProvider";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { defaultSiteSettings, MediaType } from "@streamvault/shared";
import "./styles.css";
import { SiteConfigProvider } from "./features/settings/SiteConfigProvider";
import { StartupScreen } from "./features/settings/StartupScreen";
import { applyTheme } from "./features/settings/ThemeProvider";
import { MotionConfig } from "framer-motion";
import { adminToastEvent } from "./features/admin/CommandPalette";
import { detectPlatform, PlatformContext } from "./platform";

const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: () =>
      window.dispatchEvent(
        new CustomEvent(adminToastEvent, { detail: { kind: "success" } }),
      ),
    onError: () =>
      window.dispatchEvent(
        new CustomEvent(adminToastEvent, { detail: { kind: "error" } }),
      ),
  }),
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
const LoginPage = React.lazy(async () => ({
  default: (await import("./features/auth/LoginPage")).LoginPage,
}));
const RegisterPage = React.lazy(async () => ({
  default: (await import("./features/auth/RegisterPage")).RegisterPage,
}));
const AccountPage = React.lazy(async () => ({
  default: (await import("./features/auth/AccountPage")).AccountPage,
}));
const TimelinePage = React.lazy(async () => ({ default: (await import("./features/catalog/TimelinePage")).TimelinePage }));
const AccountLinkPage = React.lazy(async () => ({
  default: (await import("./features/auth/AccountLinkPage")).AccountLinkPage,
}));
const AdminPage = React.lazy(async () => ({
  default: (await import("./features/admin/AdminPage")).AdminPage,
}));
const UsersPage = React.lazy(async () => ({
  default: (await import("./features/admin/UsersManagementPage"))
    .UsersManagementPage,
}));
const TrashPage = React.lazy(async () => ({
  default: (await import("./features/admin/TrashPage")).TrashPage,
}));
const SystemPage = React.lazy(async () => ({
  default: (await import("./features/admin/SystemPage")).SystemPage,
}));
const GenresPage = React.lazy(async () => ({
  default: (await import("./features/admin/GenresPage")).GenresPage,
}));
const CollectionsPage = React.lazy(async () => ({
  default: (await import("./features/admin/CollectionsPage")).CollectionsPage,
}));
const AdminAlbumsPage = React.lazy(async () => ({ default: (await import("./features/albums/AdminAlbumsPage")).AdminAlbumsPage }));
const AdminAlbumEditor = React.lazy(async () => ({ default: (await import("./features/albums/AdminAlbumEditor")).AdminAlbumEditor }));
const AlbumsHomePage = React.lazy(async () => ({ default: (await import("./features/albums-public/PublicAlbumsPages")).AlbumsHomePage }));
const AlbumsModelsPage = React.lazy(async () => ({ default: (await import("./features/albums-public/PublicAlbumsPages")).AlbumsModelsPage }));
const AlbumsModelPage = React.lazy(async () => ({ default: (await import("./features/albums-public/PublicAlbumsPages")).AlbumsModelPage }));
const AlbumsCategoryPage = React.lazy(async () => ({ default: (await import("./features/albums-public/PublicAlbumsPages")).AlbumsCategoryPage }));
const AlbumDetailPage = React.lazy(async () => ({ default: (await import("./features/albums-public/PublicAlbumsPages")).AlbumDetailPage }));
const AlbumDemoPage = import.meta.env.DEV ? React.lazy(async () => ({ default: (await import("./features/albums-public/components/animated-photo-album/AlbumDemoPage")).AlbumDemoPage })) : null;
const ImportPage = React.lazy(async () => ({
  default: (await import("./features/import/ImportPage")).ImportPage,
}));
const LibraryPage = React.lazy(async () => ({
  default: (await import("./features/files/LibraryPage")).LibraryPage,
}));
const TelegramBrowser = React.lazy(async () => ({
  default: (await import("./features/telegram-browser/TelegramBrowser"))
    .TelegramBrowser,
}));
const SettingsPage = React.lazy(async () => ({
  default: (await import("./features/settings/SettingsPage")).SettingsPage,
}));
const MediaListPage = React.lazy(async () => ({
  default: (await import("./features/admin/MediaListPage")).MediaListPage,
}));
const CatalogHomePage = React.lazy(async () => ({
  default: (await import("./features/catalog/CatalogHomePage")).CatalogHomePage,
}));
const CatalogBrowsePage = React.lazy(async () => ({
  default: (await import("./features/catalog/BrowsePages")).CatalogBrowsePage,
}));
const CatalogListingPage = React.lazy(async () => ({
  default: (await import("./features/catalog/CatalogListingPage"))
    .CatalogListingPage,
}));
const CatalogSearchPage = React.lazy(async () => ({
  default: (await import("./features/catalog/SearchPage")).CatalogSearchPage,
}));
const GenrePage = React.lazy(async () => ({
  default: (await import("./features/catalog/ExtraBrowsePages")).GenrePage,
}));
const CollectionPage = React.lazy(async () => ({
  default: (await import("./features/catalog/ExtraBrowsePages")).CollectionPage,
}));
const TitlePage = React.lazy(async () => ({
  default: (await import("./features/catalog/TitlePage")).TitlePage,
}));
const MyListPage = React.lazy(async () => ({
  default: (await import("./features/catalog/MyListPage")).MyListPage,
}));
const WatchPage = React.lazy(async () => ({
  default: (await import("./features/player/WatchPage")).WatchPage,
}));
function PublicRouteLoading() {
  const { t } = useTranslation("catalog");
  return (
    <main
      className="sv-page"
      role="status"
      aria-label={t("states.loadingMore")}
    >
      <div className="sv-skeleton sv-route-skeleton" />
      <div className="sv-skeleton sv-route-skeleton-small" />
    </main>
  );
}
const MediaEditorPage = React.lazy(async () => ({
  default: (await import("./features/admin/MediaEditorPage")).MediaEditorPage,
}));
const RolesPage = React.lazy(async () => ({
  default: (await import("./features/admin/RolesPage")).RolesPage,
}));
const AuditLogPage = React.lazy(async () => ({
  default: (await import("./features/admin/AdminReferencePages")).AuditLogPage,
}));
const JobsPage = React.lazy(async () => ({
  default: (await import("./features/admin/JobsPage")).JobsPage,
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
const appRoot = ReactDOM.createRoot(root);
const savedTheme = localStorage.getItem("streamvault.theme");
applyTheme(savedTheme === "dark" || savedTheme === "light" || savedTheme === "system" ? savedTheme : defaultSiteSettings.theme.defaultTheme, defaultSiteSettings.theme);
appRoot.render(<StartupScreen brandName={defaultSiteSettings.branding.siteName} />);

async function renderApp(): Promise<void> {
  const platform = await detectPlatform();
  platform.ready();
  platform.expand();
  appRoot.render(
    <React.StrictMode>
      <PlatformContext.Provider value={platform}>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AuthProvider>
              <SiteConfigProvider>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route
                      index
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <CatalogHomePage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="movies"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <CatalogBrowsePage type={MediaType.Movie} />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="series"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <CatalogBrowsePage type={MediaType.Series} />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="new"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <CatalogListingPage kind="new" />
                        </React.Suspense>
                      }
                    />
                    <Route path="feed" element={<React.Suspense fallback={<PublicRouteLoading />}><TimelinePage /></React.Suspense>} />
                    <Route path="albums" element={<React.Suspense fallback={<PublicRouteLoading />}><AlbumsHomePage /></React.Suspense>} />
                    <Route path="models" element={<React.Suspense fallback={<PublicRouteLoading />}><AlbumsModelsPage /></React.Suspense>} />
                    <Route path="model/:slug" element={<React.Suspense fallback={<PublicRouteLoading />}><AlbumsModelPage /></React.Suspense>} />
                    <Route path="album/:slug" element={<React.Suspense fallback={<PublicRouteLoading />}><AlbumDetailPage /></React.Suspense>} />
                    {AlbumDemoPage && <Route path="dev/album-demo" element={<React.Suspense fallback={<PublicRouteLoading />}><AlbumDemoPage /></React.Suspense>} />}
                    <Route path="category/:slug" element={<React.Suspense fallback={<PublicRouteLoading />}><AlbumsCategoryPage /></React.Suspense>} />
                    <Route
                      path="search"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <CatalogSearchPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="genre/:slug"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <GenrePage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="collection/:slug"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <CollectionPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="title/:slug"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <TitlePage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="watch/:slug"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <WatchPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="my-list"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <MyListPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="login"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <LoginPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="register"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <RegisterPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="account"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <AccountPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="accept-invite"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <AccountLinkPage mode="invite" />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="reset-password"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <AccountLinkPage mode="reset" />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="forgot-password"
                      element={
                        <React.Suspense fallback={<PublicRouteLoading />}>
                          <AccountLinkPage mode="request" />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="admin/*"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <AdminPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/import"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <ImportPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/library/telegram"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <TelegramBrowser standalone />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/library"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <LibraryPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/settings"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <SettingsPage />
                          </React.Suspense>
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
                      path="admin/users"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <UsersPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/trash"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <TrashPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/system"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <SystemPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/genres"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <GenresPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/collections"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <CollectionsPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route path="admin/albums" element={<ProtectedRoute><React.Suspense fallback={<MediaRouteLoading />}><AdminAlbumsPage /></React.Suspense></ProtectedRoute>} />
                    <Route path="admin/albums/new" element={<ProtectedRoute><React.Suspense fallback={<MediaRouteLoading />}><AdminAlbumEditor /></React.Suspense></ProtectedRoute>} />
                    <Route path="admin/albums/:id/edit" element={<ProtectedRoute><React.Suspense fallback={<MediaRouteLoading />}><AdminAlbumEditor /></React.Suspense></ProtectedRoute>} />
                    <Route
                      path="admin/roles"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <RolesPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/jobs"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <JobsPage />
                          </React.Suspense>
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/audit-log"
                      element={
                        <ProtectedRoute>
                          <React.Suspense fallback={<MediaRouteLoading />}>
                            <AuditLogPage />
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
                    <Route
                      path="admin/media/:id/edit"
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
      </MotionConfig>
      </PlatformContext.Provider>
    </React.StrictMode>,
  );
}

void renderApp();
