import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useFiles } from "../files/api/hooks";
import { useAdminMedia } from "./api/hooks";
import { UserRole } from "@streamvault/shared";

export const adminToastEvent = "streamvault:admin-toast";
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
