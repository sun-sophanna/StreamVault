import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useCatalogGenreTree } from "../features/catalog/api/hooks";
import { catalogLanguage } from "../features/catalog/catalogUtils";
import { formatNumber } from "../lib/formatters";

export function GenresMenu({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { t, i18n } = useTranslation("common");
  const lang = catalogLanguage(i18n.language);
  const genres = useCatalogGenreTree(lang);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className={mobile ? "sv-mobile-genres" : "sv-genres-anchor"}
      onMouseEnter={() => {
        if (!mobile && window.matchMedia("(hover: hover)").matches)
          setOpen(true);
      }}
      onMouseLeave={() => {
        if (!mobile) setOpen(false);
      }}
    >
      <button
        type="button"
        className="sv-nav-link"
        aria-expanded={open}
        aria-haspopup={!mobile ? "menu" : undefined}
        aria-controls={mobile ? "sv-mobile-genres" : "sv-genres-panel"}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {t("site.genres")} <span aria-hidden="true">⌄</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={mobile ? "sv-mobile-genres" : "sv-genres-panel"}
            role={!mobile ? "menu" : undefined}
            className={mobile ? "sv-genres-accordion" : "sv-mega-menu"}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 8 }}
          >
            {genres.isLoading && (
              <p className="sv-muted">{t("status.loading")}</p>
            )}
            {genres.data?.map((genre) => (
              <div key={genre.id} className="sv-mega-column">
                <Link
                  to={`/genre/${encodeURIComponent(genre.slug)}`}
                  onClick={() => {
                    setOpen(false);
                    onNavigate?.();
                  }}
                  className="sv-mega-heading"
                >
                  {genre.name}
                  <small>{formatNumber(genre.count, lang)}</small>
                </Link>
                {genre.subgenres.map((sub) => (
                  <Link
                    key={sub.id}
                    to={`/genre/${encodeURIComponent(genre.slug)}?subgenre=${encodeURIComponent(sub.id)}`}
                    onClick={() => {
                      setOpen(false);
                      onNavigate?.();
                    }}
                    className="sv-mega-sub"
                  >
                    {sub.name}
                    <small>{formatNumber(sub.count, lang)}</small>
                  </Link>
                ))}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
