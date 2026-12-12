import { useEffect, useRef, useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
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
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 600px)").matches);
  const suggestions = useCatalogSuggest(
    debounced,
    catalogLanguage(i18n.language),
  );
  const history = useCatalogSearchHistory(open && Boolean(user));
  const trending = useCatalogTrendingSearches();
  const clear = useClearCatalogSearchHistory();
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 600px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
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
  const content = (
    <>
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
    </>
  );
  return mobile ? <Sheet open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <SheetContent side="top" showCloseButton={false} className="sv-public-drawer sv-search-dialog max-h-[85dvh] overflow-y-auto p-0">
      <SheetTitle className="sr-only">{t("search.label")}</SheetTitle>{content}
    </SheetContent>
  </Sheet> : <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent showCloseButton={false} aria-label={t("search.label")}
      className="sv-public-menu sv-search-dialog !max-w-[min(96vw,680px)] gap-0 overflow-hidden p-0">
      <DialogTitle className="sr-only">{t("search.label")}</DialogTitle>{content}
    </DialogContent>
  </Dialog>;
}
