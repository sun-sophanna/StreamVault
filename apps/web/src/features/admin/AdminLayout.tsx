import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  Clapperboard,
  ChevronsUpDown,
  Folder,
  Home,
  ExternalLink,
  Import,
  ListTodo,
  LogOut,
  ScrollText,
  Search,
  Send,
  Settings,
  Shield,
  Tags,
  User,
  Users,
  Layers,
  Images,
  Moon,
  Languages,
  Monitor,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { SYSTEM_ROLE_PERMISSIONS, UserRole } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../../components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "../../components/ui/sidebar";
import { Toaster } from "../../components/ui/sonner";
import { TooltipProvider } from "../../components/ui/tooltip";
import { adminToast } from "../../components/admin/toast";
import telemediaBrand from "../../assets/telemedia-brand.png";
import { languageStorageKey } from "../../i18n";
import { useAuth } from "../auth/AuthProvider";
import { usePermission } from "../auth/usePermission";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { useTheme } from "../settings/ThemeProvider";
import { useJobs } from "./api/jobsApi";
import { StartedJobToasts } from "./StartedJobToasts";
import { adminToastEvent, CommandPalette } from "./CommandPalette";

type GroupId = "overview" | "content" | "people" | "system";
type NavId =
  | "dashboard"
  | "library"
  | "telegramBrowser"
  | "media"
  | "collections"
  | "albums"
  | "genres"
  | "import"
  | "users"
  | "roles"
  | "settings"
  | "jobs"
  | "audit";
const sections: Array<{
  id: GroupId;
  items: Array<{ id: NavId; path: string; icon: LucideIcon }>;
}> = [
  { id: "overview", items: [{ id: "dashboard", path: "/admin", icon: Home }] },
  {
    id: "content",
    items: [
      { id: "library", path: "/admin/library", icon: Folder },
      { id: "telegramBrowser", path: "/admin/library/telegram", icon: Send },
      { id: "media", path: "/admin/media", icon: Clapperboard },
      { id: "collections", path: "/admin/collections", icon: Layers },
      { id: "albums", path: "/admin/albums", icon: Images },
      { id: "genres", path: "/admin/genres", icon: Tags },
      { id: "import", path: "/admin/import", icon: Import },
    ],
  },
  {
    id: "people",
    items: [
      { id: "users", path: "/admin/users", icon: Users },
      { id: "roles", path: "/admin/roles", icon: Shield },
    ],
  },
  {
    id: "system",
    items: [
      { id: "settings", path: "/admin/settings", icon: Settings },
      { id: "jobs", path: "/admin/jobs", icon: ListTodo },
      { id: "audit", path: "/admin/audit-log", icon: ScrollText },
    ],
  },
];

function savedSidebarOpen() {
  return !document.cookie.split("; ").includes("sidebar_state=false");
}

function AdminNavigation({ failedJobs }: { failedJobs: number }) {
  const { t } = useTranslation("admin");
  const location = useLocation();
  const { user } = useAuth();
  const granted = user ? user.permissions ?? SYSTEM_ROLE_PERMISSIONS[user.role] : [];
  const canManageUsers = usePermission("users.manage");
  const canManageRoles = usePermission("roles.manage");
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarContent>
      {sections
        .filter((section) => section.id !== "people" || canManageUsers || canManageRoles)
        .map((section) => (
          <SidebarGroup key={section.id}>
            <SidebarGroupLabel>
              {t(`adminLayout.groups.${section.id}`)}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items
                  .filter(
                    (item) =>
                      item.id === "users" ? canManageUsers :
                      item.id === "roles" ? canManageRoles :
                      item.id === "jobs" ? user?.role === UserRole.Admin :
                      item.id === "telegramBrowser" ? granted.includes("import.run") :
                      item.id === "albums" ? granted.includes("albums.manage") :
                      user?.role !== UserRole.Admin && user?.role !== UserRole.Editor ? false :
                      item.id === "settings" ? granted.includes("settings.manage") :
                      item.id === "audit" ? user?.role === UserRole.Admin : true,
                  )
                  .map(({ id, path, icon: Icon }) => {
                    const active =
                      path === "/admin"
                        ? location.pathname === path
                        : location.pathname === path ||
                          (path === "/admin/albums" && location.pathname.startsWith("/admin/albums/")) ||
                          (path === "/admin/media" &&
                            location.pathname.startsWith("/admin/media/"));
                    return (
                      <SidebarMenuItem key={id}>
                        <SidebarMenuButton
                          render={
                            <Link
                              to={path}
                              onClick={() => setOpenMobile(false)}
                            />
                          }
                          isActive={active}
                          tooltip={t(`adminLayout.nav.${id}`)}
                          aria-current={active ? "page" : undefined}
                        >
                          <Icon aria-hidden="true" />
                          <span>{t(`adminLayout.nav.${id}`)}</span>
                        </SidebarMenuButton>
                        {id === "jobs" && failedJobs > 0 && (
                          <SidebarMenuBadge
                            aria-label={t("adminLayout.failedJobs", {
                              count: failedJobs,
                            })}
                          >
                            {failedJobs}
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                  })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
    </SidebarContent>
  );
}

function AdminChrome({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation("admin");
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { branding, languages } = useSiteSettings();
  const { mode, setMode } = useTheme();
  const jobs = useJobs({}, user?.role === UserRole.Admin);
  const failedJobs = jobs.data?.recentFailed ?? [];
  const failedJobCount = jobs.data?.failedCount ?? 0;
  const [palette, setPalette] = useState(false);
  const active =
    sections
      .flatMap((section) => section.items)
      .find((item) => item.path === location.pathname) ??
    sections
      .flatMap((section) => section.items)
      .find(
        (item) =>
          item.id === "media" && location.pathname.startsWith("/admin/media/"),
      );
  const currentLanguage = i18n.language.startsWith("en") ? "en" : "km";
  const nextLanguage = currentLanguage === "en" ? "km" : "en";
  const shortcut = navigator.platform.toLowerCase().includes("mac")
    ? "⌘ K"
    : "Ctrl K";
  const toggleLanguage = () => {
    if (!languages.enabled.includes(nextLanguage)) return;
    try {
      localStorage.setItem(languageStorageKey, nextLanguage);
    } catch {
      // Language still changes for this visit.
    }
    void i18n.changeLanguage(nextLanguage);
  };
  const toggleTheme = () =>
    setMode(mode === "dark" ? "light" : mode === "light" ? "system" : "dark");
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette((value) => !value);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: "success" | "error" }>)
        .detail;
      if (detail.kind === "success") adminToast.success();
      else adminToast.error();
    };
    window.addEventListener(adminToastEvent, listener);
    return () => window.removeEventListener(adminToastEvent, listener);
  }, []);
  return (
    <TooltipProvider>
      <StartedJobToasts />
      <Sidebar collapsible="icon" className="sv-admin-sidebar">
        <SidebarHeader className="sv-admin-sidebar-header justify-center gap-3 border-b border-sidebar-border py-3">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                render={<Link to="/admin" />}
                size="lg"
                tooltip={branding.siteName}
                aria-label={branding.siteName}
                className="h-12 border border-sidebar-border bg-white p-1 hover:bg-white group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0!"
              >
                <img
                  src={telemediaBrand}
                  alt=""
                  className="h-10 w-full scale-[1.5] object-contain group-data-[collapsible=icon]:hidden"
                />
                <span className="hidden size-8 shrink-0 overflow-hidden rounded-md bg-white group-data-[collapsible=icon]:block">
                  <img
                    src={telemediaBrand}
                    alt=""
                    className="h-12 w-36 max-w-none -translate-x-3 -translate-y-1.5"
                  />
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <Button
            type="button"
            variant="outline"
            className="sv-admin-sidebar-search w-full justify-start gap-2 text-sidebar-foreground/65 group-data-[collapsible=icon]:hidden"
            onClick={() => setPalette(true)}
          >
            <Search className="size-4" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{t("adminLayout.search")}</span>
            <kbd className="text-xs">{shortcut}</kbd>
          </Button>
        </SidebarHeader>
        <AdminNavigation failedJobs={failedJobCount} />
        <SidebarFooter className="border-t border-sidebar-border">
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="flex h-14 w-full items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-2 text-left text-sidebar-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-primary group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0"
                  title={user?.email ?? t("adminLayout.profile")}
                  aria-label={t("adminLayout.profile")}
                >
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-primary/10 font-semibold text-primary">
                      {user?.email?.charAt(0).toUpperCase() || (
                        <User className="size-4" />
                      )}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 space-y-0.5 group-data-[collapsible=icon]:hidden">
                    <span className="block truncate text-sm font-medium leading-none">
                      {user?.email}
                    </span>
                    <span className="block text-xs leading-none text-sidebar-foreground/60">
                      {t(`users.roles.${user?.role ?? "viewer"}`)}
                    </span>
                  </span>
                  <ChevronsUpDown
                    className="size-4 shrink-0 text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden"
                    aria-hidden="true"
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side="top"
                  align="start"
                  className="min-w-56"
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/account")}>
                      <User className="size-4" />
                      {t("adminLayout.profile")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate("/")}>
                      <ExternalLink className="size-4" />
                      {t("adminLayout.viewWebsite")}
                    </DropdownMenuItem>
                    {languages.enabled.length > 1 && (
                      <DropdownMenuItem onClick={toggleLanguage}>
                        <Languages className="size-4" />
                        {t("adminLayout.language")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={toggleTheme}>
                      <Moon className="size-4" />
                      {t("adminLayout.theme")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => void logout().then(() => navigate("/login"))}
                  >
                    <LogOut className="size-4" />
                    {t("adminLayout.logout")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="sv-admin-inset min-w-0 bg-background">
        <header className="sv-admin-topbar sticky top-0 z-20 flex h-16 min-h-16 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-5">
          <SidebarTrigger aria-label={t("adminLayout.toggleSidebar")} />
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link to="/admin" />}>
                  {t("adminLayout.nav.dashboard")}
                </BreadcrumbLink>
              </BreadcrumbItem>
              {active && active.id !== "dashboard" && (
                <>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>
                      {t(`adminLayout.nav.${active.id}`)}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          <Link
            to="/"
            aria-label={t("adminLayout.viewWebsite")}
            title={t("adminLayout.viewWebsite")}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary sm:px-3"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">{t("adminLayout.viewWebsite")}</span>
          </Link>
          <Button
            variant="outline"
            className="hidden min-w-36 justify-start text-muted-foreground sm:flex"
            onClick={() => setPalette(true)}
          >
            <Search className="size-4" />
            {t("adminLayout.search")}
            <kbd className="ml-auto text-xs">{shortcut}</kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="sm:hidden"
            aria-label={t("adminLayout.search")}
            onClick={() => setPalette(true)}
          >
            <Search />
          </Button>
          {languages.enabled.length > 1 && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("adminLayout.language")}
              title={t("adminLayout.language")}
              onClick={toggleLanguage}
            >
              <Languages />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("adminLayout.theme")}
            title={t("adminLayout.theme")}
            onClick={toggleTheme}
          >
            {mode === "dark" ? (
              <Moon />
            ) : mode === "light" ? (
              <Sun />
            ) : (
              <Monitor />
            )}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
              aria-label={
                failedJobCount
                  ? t("adminLayout.failedJobs", { count: failedJobCount })
                  : t("adminLayout.notifications")
              }
            >
              <Bell className="size-4" />
              {failedJobCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 size-1.5 rounded-full bg-destructive"
                />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {t("adminLayout.notifications")}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {failedJobs.length ? (
                  failedJobs.slice(0, 5).map((job) => (
                    <DropdownMenuItem
                      key={job.id}
                      onClick={() => navigate("/admin/jobs")}
                    >
                      {job.type}
                    </DropdownMenuItem>
                  ))
                ) : (
                  <DropdownMenuItem disabled>
                    {t("adminLayout.noNotifications")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <div className="sv-admin-content mx-auto w-full max-w-[90rem] min-w-0 flex-1 px-3 py-4 leading-[1.7] sm:px-4 lg:px-6">
          {children}
        </div>
      </SidebarInset>
      <CommandPalette open={palette} close={() => setPalette(false)} />
      <Toaster />
    </TooltipProvider>
  );
}

export function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider className="sv-admin-shell" defaultOpen={savedSidebarOpen()}>
      <AdminChrome>{children}</AdminChrome>
    </SidebarProvider>
  );
}
