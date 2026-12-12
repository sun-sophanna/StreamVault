import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { useCatalogGenreTree } from "../features/catalog/api/hooks";
import { catalogLanguage } from "../features/catalog/catalogUtils";
import { formatNumber } from "../lib/formatters";

export function GenresMenu({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const { t, i18n } = useTranslation("common");
  const lang = catalogLanguage(i18n.language);
  const genres = useCatalogGenreTree(lang);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);
  useEffect(() => () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current); }, []);
  const openMenu = () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current); setOpen(true); };
  const closeMenu = () => { closeTimer.current = window.setTimeout(() => setOpen(false), 150); };
  const content = <>
    {genres.isLoading && <p className="sv-muted">{t("status.loading")}</p>}
    {genres.data?.map((genre) => <div key={genre.id} className="sv-mega-column">
      {mobile ? <Link to={`/genre/${encodeURIComponent(genre.slug)}`} onClick={onNavigate} className="sv-mega-heading">
        {genre.name}<small>{formatNumber(genre.count, lang)}</small>
      </Link> : <DropdownMenuItem render={<Link to={`/genre/${encodeURIComponent(genre.slug)}`} onClick={onNavigate} className="sv-mega-heading" />}>
        {genre.name}<small>{formatNumber(genre.count, lang)}</small>
      </DropdownMenuItem>}
      {genre.subgenres.map((sub) => mobile ? <Link key={sub.id}
        to={`/genre/${encodeURIComponent(genre.slug)}?subgenre=${encodeURIComponent(sub.id)}`}
        onClick={onNavigate} className="sv-mega-sub">
        {sub.name}<small>{formatNumber(sub.count, lang)}</small>
      </Link> : <DropdownMenuItem key={sub.id} render={<Link
        to={`/genre/${encodeURIComponent(genre.slug)}?subgenre=${encodeURIComponent(sub.id)}`}
        onClick={onNavigate} className="sv-mega-sub" />}>
        {sub.name}<small>{formatNumber(sub.count, lang)}</small>
      </DropdownMenuItem>)}
    </div>)}
  </>;
  if (mobile) return <details className="sv-mobile-genres">
    <summary className="sv-nav-link sv-browse-trigger cursor-pointer">{t("nav.browse")}<ChevronDown size={14} aria-hidden="true" /></summary>
    <div className="sv-genres-accordion">{content}</div>
  </details>;
  return <span onMouseEnter={openMenu} onMouseLeave={closeMenu}>
  <DropdownMenu open={open} onOpenChange={setOpen}>
    <DropdownMenuTrigger className="sv-nav-link sv-browse-trigger" data-active={open}>{t("nav.browse")}<ChevronDown size={14} aria-hidden="true" /></DropdownMenuTrigger>
    <DropdownMenuContent align="start" onMouseEnter={openMenu} onMouseLeave={closeMenu}
      className="sv-public-menu sv-mega-menu grid max-h-[70vh] max-w-[min(92vw,900px)] grid-cols-2 gap-4 overflow-y-auto p-5 sm:grid-cols-3">
      {content}
    </DropdownMenuContent>
  </DropdownMenu></span>;
}
