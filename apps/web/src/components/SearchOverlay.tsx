import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../features/auth/AuthProvider";
import {
  useCatalogSearchHistory,
  useCatalogSuggest,
  useCatalogTrendingSearches,
  useClearCatalogSearchHistory,
} from "../features/catalog/api/hooks";
import { catalogLanguage } from "../features/catalog/catalogUtils";

export function SearchOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("catalog");
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const suggestions = useCatalogSuggest(
    debounced,
    catalogLanguage(i18n.language),
  );
  const history = useCatalogSearchHistory(open && Boolean(user));
  const trending = useCatalogTrendingSearches();
  const clear = useClearCatalogSearchHistory();
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    input.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !dialog.current) return;
      const focusable = Array.from(
        dialog.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input:not([disabled])",
        ),
      );
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable.at(-1)?.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === focusable.at(-1)
      ) {
        event.preventDefault();
        focusable[0]?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [query]);
  const go = (value: string) => {
    navigate(`/search?q=${encodeURIComponent(value)}`);
    onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    go(query.trim());
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sv-overlay"
          role="presentation"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? undefined : { opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.section
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-label={t("search.label")}
            className="sv-search-dialog"
            initial={reduce ? false : { y: -18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? undefined : { y: -12, opacity: 0 }}
          >
            <form onSubmit={submit} className="sv-search-field">
              <span aria-hidden="true">⌕</span>
              <input
                ref={input}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("search.placeholder")}
                aria-label={t("search.label")}
              />
              <button type="submit" className="sv-pill sv-pill-accent">
                {t("actions.search")}
              </button>
              <button
                type="button"
                className="sv-icon-button"
                onClick={onClose}
                aria-label={t("actions.close")}
              >
                ×
              </button>
            </form>
            <div className="sv-search-list">
              {debounced.length >= 2 ? (
                <>
                  <p className="sv-overline">{t("search.suggestions")}</p>
                  {suggestions.isLoading && (
                    <p className="sv-muted">{t("states.loadingMore")}</p>
                  )}
                  {suggestions.data?.map((item) =>
                    item.kind === "title" && item.slug ? (
                      <Link
                        key={`${item.kind}-${item.id}`}
                        to={`/title/${encodeURIComponent(item.slug)}`}
                        onClick={onClose}
                        className="sv-search-option"
                      >
                        <span aria-hidden="true">▣</span>
                        {item.label}
                      </Link>
                    ) : (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        className="sv-search-option"
                        onClick={() => go(item.label)}
                      >
                        <span aria-hidden="true">◉</span>
                        {item.label}
                      </button>
                    ),
                  )}
                  {!suggestions.isLoading && !suggestions.data?.length && (
                    <p className="sv-muted">{t("states.noMatches")}</p>
                  )}
                </>
              ) : (
                <>
                  {history.data && history.data.length > 0 && (
                    <div className="sv-search-heading">
                      <span className="sv-overline">{t("search.recent")}</span>
                      <button type="button" onClick={() => clear.mutate()}>
                        {t("search.clearRecent")}
                      </button>
                    </div>
                  )}
                  {history.data?.slice(0, 5).map((entry) => (
                    <button
                      type="button"
                      key={entry.query}
                      className="sv-search-option"
                      onClick={() => go(entry.query)}
                    >
                      <span aria-hidden="true">↺</span>
                      {entry.query}
                    </button>
                  ))}
                  <p className="sv-overline">{t("search.trending")}</p>
                  {trending.data?.slice(0, 5).map((entry) => (
                    <button
                      type="button"
                      key={entry.query}
                      className="sv-search-option"
                      onClick={() => go(entry.query)}
                    >
                      <span aria-hidden="true">↗</span>
                      {entry.query}
                    </button>
                  ))}
                </>
              )}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
