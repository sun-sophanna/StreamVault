import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { ThemeSwitcher } from "../../components/ThemeSwitcher";
import { useAuth } from "../auth/AuthProvider";
import { useFiles } from "../files/api/hooks";
import { useAdminMedia } from "./api/hooks";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { UserRole } from "@streamvault/shared";

export const adminToastEvent = "streamvault:admin-toast";
type Toast = { id: number; kind: "success" | "error" };
const groups = [
  {
    id: "workspace",
    items: [
      ["dashboard", "/admin", "◫"],
      ["library", "/admin/library", "▤"],
      ["catalog", "/admin/media", "▣"],
      ["import", "/admin/import", "⇩"],
    ],
  },
  {
    id: "manage",
    items: [
      ["genres", "/admin/genres", "◇"],
      ["collections", "/admin/collections", "▧"],
      ["users", "/admin/users", "♧"],
      ["roles", "/admin/roles", "♧"],
      ["trash", "/admin/trash", "♲"],
    ],
  },
  {
    id: "configure",
    items: [
      ["settings", "/admin/settings", "⚙"],
      ["system", "/admin/system", "◉"],
      ["jobs", "/admin/jobs", "◉"],
      ["audit", "/admin/audit-log", "◉"],
    ],
  },
] as const;
const allItems = [...groups[0].items, ...groups[1].items, ...groups[2].items];

export function CommandPalette({
  open,
  close,
}: {
  open: boolean;
  close: () => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const navigate = useNavigate();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [query, setQuery] = useState("");
  const media = useAdminMedia(open);
  const files = useFiles(
    {
      folderId: null,
      q: query,
      page: 1,
      limit: 8,
      sort: "createdAt:desc",
      all: true,
    },
    open && Boolean(query),
  );
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(value.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [value]);
  useEffect(() => {
    if (!open) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    input.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "Tab") {
        const dialog = input.current?.closest("[role=dialog]");
        const controls = [
          ...(dialog?.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled)",
          ) ?? []),
        ];
        if (!controls.length) return;
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [open, close]);
  const visit = (path: string) => {
    navigate(path);
    close();
    setValue("");
  };
  const matchingPages = allItems.filter(
    ([id]) =>
      (user?.role === UserRole.Admin ||
        (id !== "users" &&
          id !== "roles" &&
          id !== "settings" &&
          id !== "audit")) &&
      (!query ||
        t(`shell.nav.${id}`)
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase())),
  );
  const matchingMedia = (media.data ?? [])
    .filter(
      (item) =>
        !query ||
        item.slug.toLocaleLowerCase().includes(query.toLocaleLowerCase()) ||
        item.translations.some((row) =>
          row.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
        ),
    )
    .slice(0, 6);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sv-admin-command-backdrop"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? undefined : { opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t("shell.commandTitle")}
            className="sv-admin-command"
            initial={reduce ? false : { opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -16 }}
          >
            <input
              ref={input}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={t("shell.commandPlaceholder")}
              aria-label={t("shell.commandTitle")}
            />
            <div className="sv-admin-command-results">
              <p>{t("shell.pages")}</p>
              {matchingPages.map(([id, path, icon]) => (
                <button type="button" key={id} onClick={() => visit(path)}>
                  <span aria-hidden="true">{icon}</span>
                  {t(`shell.nav.${id}`)}
                </button>
              ))}
              {matchingMedia.length > 0 && <p>{t("shell.mediaResults")}</p>}
              {matchingMedia.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => visit(`/admin/media/${item.id}`)}
                >
                  <span aria-hidden="true">▣</span>
                  {item.translations.find(
                    (row) =>
                      row.locale ===
                      (i18n.language.startsWith("en") ? "en" : "km"),
                  )?.title ??
                    item.translations.find((row) => row.locale === "en")
                      ?.title ??
                    item.slug}
                </button>
              ))}
              {query && files.data?.items.length ? (
                <p>{t("shell.fileResults")}</p>
              ) : null}
              {query &&
                files.data?.items.map((file) => (
                  <button
                    type="button"
                    key={file.id}
                    onClick={() => visit(`/admin/library?file=${file.id}`)}
                  >
                    <span aria-hidden="true">▤</span>
                    {file.name}
                  </button>
                ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation("admin");
  const location = useLocation();
  const { user } = useAuth();
  const settings = useSiteSettings();
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("streamvault.admin.collapsed") === "true",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const reduce = useReducedMotion();
  useEffect(() => {
    localStorage.setItem("streamvault.admin.collapsed", String(collapsed));
  }, [collapsed]);
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette((current) => !current);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    const toast = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: Toast["kind"] }>).detail;
      const id = Date.now() + Math.random();
      setToasts((old) => [...old, { id, kind: detail.kind }]);
      window.setTimeout(
        () => setToasts((old) => old.filter((item) => item.id !== id)),
        4000,
      );
    };
    window.addEventListener(adminToastEvent, toast);
    return () => window.removeEventListener(adminToastEvent, toast);
  }, []);
  const current = useMemo(
    () =>
      [...allItems]
        .reverse()
        .find(([, path]) =>
          path === "/admin"
            ? location.pathname === path
            : location.pathname.startsWith(path),
        ),
    [location.pathname],
  );
  const breadcrumb = current
    ? t(`shell.nav.${current[0]}`)
    : t("shell.nav.dashboard");
  const renderSidebar = (mobile = false) => (
    <aside className="sv-admin-sidebar" aria-label={t("shell.navigation")}>
      <div className="sv-admin-sidebar-head">
        <Link to="/admin" className="sv-admin-logo">
          <span aria-hidden="true">▶</span>
          {(!collapsed || mobile) && (
            <strong>{settings.branding.siteName}</strong>
          )}
        </Link>
        {!mobile && (
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? t("shell.expand") : t("shell.collapse")}
          >
            {collapsed ? "»" : "«"}
          </button>
        )}
      </div>
      {groups.map((group) => (
        <nav key={group.id} aria-label={t(`shell.groups.${group.id}`)}>
          <p className="sv-admin-nav-group">
            {(!collapsed || mobile) && t(`shell.groups.${group.id}`)}
          </p>
          {group.items
            .filter(
              ([id]) =>
                user?.role === UserRole.Admin ||
                (id !== "users" && id !== "settings"),
            )
            .map(([id, path, icon]) => (
              <NavLink
                key={id}
                to={path}
                end={path === "/admin"}
                title={collapsed && !mobile ? t(`shell.nav.${id}`) : undefined}
                className={({ isActive }) =>
                  `sv-admin-nav-item ${isActive ? "active" : ""}`
                }
              >
                <span aria-hidden="true">{icon}</span>
                {(!collapsed || mobile) && <span>{t(`shell.nav.${id}`)}</span>}
              </NavLink>
            ))}
        </nav>
      ))}
    </aside>
  );
  return (
    <div className={`sv-admin-workspace ${collapsed ? "collapsed" : ""}`}>
      <div className="sv-admin-desktop-sidebar">{renderSidebar()}</div>
      <div className="sv-admin-main">
        <header className="sv-admin-topbar">
          <button
            type="button"
            className="sv-admin-mobile-menu"
            onClick={() => setMobileOpen(true)}
            aria-label={t("shell.openMenu")}
          >
            ☰
          </button>
          <nav aria-label={t("shell.breadcrumbs")}>
            <Link to="/admin">{t("shell.nav.dashboard")}</Link>
            <span aria-hidden="true">/</span>
            <strong>{breadcrumb}</strong>
          </nav>
          <button
            type="button"
            className="sv-admin-command-button"
            onClick={() => setPalette(true)}
          >
            <span aria-hidden="true">⌕</span>
            {t("shell.commandPlaceholder")}
            <kbd>
              {navigator.platform.toLowerCase().includes("mac") ? "⌘" : "Ctrl"}{" "}
              K
            </kbd>
          </button>
          <div className="sv-admin-top-actions">
            <LanguageSwitcher />
            <ThemeSwitcher />
            <span className="sv-admin-user" title={user?.email}>
              {user?.email.charAt(0).toUpperCase()}
            </span>
          </div>
        </header>
        <div className="sv-admin-content">{children}</div>
      </div>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="sv-admin-mobile-backdrop"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setMobileOpen(false);
            }}
          >
            <div className="sv-admin-mobile-panel">{renderSidebar(true)}</div>
          </motion.div>
        )}
      </AnimatePresence>
      <CommandPalette open={palette} close={() => setPalette(false)} />
      <div className="sv-admin-toasts" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`sv-admin-toast ${toast.kind}`}>
            {t(
              toast.kind === "success"
                ? "shell.actionDone"
                : "shell.actionFailed",
            )}
            <button
              type="button"
              onClick={() =>
                setToasts((old) => old.filter((item) => item.id !== toast.id))
              }
              aria-label={t("shell.dismiss")}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
