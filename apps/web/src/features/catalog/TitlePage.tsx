import { MediaType } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";

import { useAuth } from "../auth/AuthProvider";
import { usePlatform } from "../../platform";
import { miniAppLink } from "../../platform/PublicBottomNavigation";
import { formatNumber } from "../../lib/formatters";
import {
  useCatalogDetail,
  useCatalogEpisodes,
  useFavorites,
  useToggleFavorite,
  useCatalogPages,
  useStreamToken,
} from "./api/hooks";
import type { CatalogDetail } from "./api/catalogApi";
import { catalogLanguage, imageUrl } from "./catalogUtils";
import { CatalogError } from "./CatalogStates";
import { PosterRow } from "./CatalogCards";
import { TitleHero } from "./TitleHero";

function ScreenshotGallery({ images }: { images: CatalogDetail["gallery"] }) {
  const { t } = useTranslation("catalog");
  const [viewport, carousel] = useEmblaCarousel({ loop: images.length > 1 });
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!carousel) return;
    const update = () => setIndex(carousel.selectedScrollSnap());
    update();
    carousel.on("select", update);
    return () => { carousel.off("select", update); };
  }, [carousel]);
  if (!images.length) return null;
  const current = images[index % images.length]!;
  return (
    <section className="sv-title-section sv-title-gallery">
      <div className="sv-section-header"><h2>{t("detail.gallery")}</h2><span>{index + 1} / {images.length}</span></div>
      <div className="relative">
        <div ref={viewport} className="sv-title-gallery-frame overflow-hidden rounded-2xl">
          <div className="flex touch-pan-y">
            {images.map((image, position) => (
              <button key={image.id} type="button" onClick={() => { carousel?.scrollTo(position); setOpen(true); }}
                aria-label={t("detail.openGallery")}
                className="min-w-0 flex-[0_0_100%] overflow-hidden bg-muted/30">
                <img src={imageUrl(image.fileId, "image")} alt={image.caption || t("detail.screenshot")}
                  loading="lazy" className="aspect-video w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
        {images.length > 1 && <>
          <button type="button" className="sv-gallery-arrow previous" onClick={() => carousel?.scrollPrev()} aria-label={t("hero.previous")}><ChevronLeft size={20} /></button>
          <button type="button" className="sv-gallery-arrow next" onClick={() => carousel?.scrollNext()} aria-label={t("hero.next")}><ChevronRight size={20} /></button>
        </>}
      </div>
      {current.caption && <p className="sv-muted">{current.caption}</p>}
      <div className="sv-gallery-thumbs">
        {images.map((image, position) => <button type="button" key={image.id}
          className={position === index ? "active" : ""} onClick={() => carousel?.scrollTo(position)}
          aria-label={t("detail.galleryImage", { number: position + 1 })} aria-current={position === index ? "true" : undefined}>
          <img src={imageUrl(image.fileId, "thumbnail")} alt="" loading="lazy" />
        </button>)}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} aria-label={t("detail.gallery")}
          className="sv-public-lightbox sv-title-lightbox !max-w-[min(96vw,1100px)] border-0 bg-black/95 p-3 text-white">
          <DialogTitle className="sr-only">{t("detail.gallery")}</DialogTitle>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => carousel?.scrollPrev()} aria-label={t("hero.previous")}><ChevronLeft /></button>
            <img src={imageUrl(current.fileId, "image")} alt={current.caption || t("detail.screenshot")}
              className="max-h-[78vh] min-w-0 object-contain" />
            <button type="button" onClick={() => carousel?.scrollNext()} aria-label={t("hero.next")}><ChevronRight /></button>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label={t("actions.close")}
            className="absolute right-4 top-4 rounded-full bg-black/70 p-2"><X size={18} /></button>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function TitlePage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation("catalog");
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = catalogLanguage(i18n.language);
  const detail = useCatalogDetail(slug, lang);
  const episodes = useCatalogEpisodes(
    slug,
    lang,
    detail.data?.type === MediaType.Series,
  );
  const favorites = useFavorites(lang, user?.id ?? null);
  const toggle = useToggleFavorite();
  const [seasonId, setSeasonId] = useState("");
  const [castViewport, castCarousel] = useEmblaCarousel({ align: "start", containScroll: "trimSnaps" });
  const [trailerSrc, setTrailerSrc] = useState<string | null>(null);
  const platform = usePlatform();
  const trailerToken = useStreamToken();
  const item = detail.data;
  const similar = useCatalogPages({
    lang,
    genre: item?.genres[0]?.slug,
    limit: 12,
  });
  const firstEpisode = episodes.data?.flatMap((season) => season.episodes)[0];
  const playFile =
    item?.type === MediaType.Series ? firstEpisode?.fileId : item?.fileId;
  const watchPath = `/watch/${encodeURIComponent(slug)}`;
  const selectedSeason =
    episodes.data?.find((season) => season.id === seasonId) ??
    episodes.data?.[0];
  if (detail.isPending)
    return (
      <main className="mx-auto max-w-7xl animate-pulse px-5 py-8 sm:px-8 lg:px-12">
        <div className="h-[420px] rounded-[2rem] bg-foreground/10" />
        <div className="mt-8 h-8 w-2/5 rounded bg-foreground/10" />
      </main>
    );
  if (detail.isError || !item)
    return (
      <main className="mx-auto max-w-7xl px-5 py-16">
        <CatalogError retry={() => void detail.refetch()} />
      </main>
    );
  const isFavorite =
    favorites.data?.some((favorite) => favorite.id === item.id) ?? false;
  const play = (path = watchPath) => {
    platform.haptic();
    if (!user) {
      navigate("/login", { state: { from: path } });
      return;
    }
    navigate(path);
  };
  return (
    <main className="sv-public-title mx-auto max-w-[96rem] px-4 pb-20 pt-5 sm:px-8 sm:pt-8 lg:px-12">
      <TitleHero item={item} lang={lang} canWatch={Boolean(playFile)}
        trailerPending={trailerToken.isPending} favoritePending={toggle.isPending} isFavorite={isFavorite}
        onWatch={() => play()} onTrailer={() => {
          if (item.trailerUrl) setTrailerSrc(item.trailerUrl);
          else if (item.trailerFileId) trailerToken.mutate(item.trailerFileId, {
            onSuccess: (result) => setTrailerSrc(result.url),
          });
        }} onFavorite={() => {
          platform.haptic();
          if (!user) { navigate("/login", { state: { from: location.pathname } }); return; }
          toggle.mutate(item.id, {
            onSuccess: () => toast.success(t(isFavorite ? "actions.removeList" : "actions.addList")),
            onError: () => toast.error(t("states.error")),
          });
        }} />
      <button type="button" className="sv-title-share mb-8 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:border-primary" onClick={() => void platform.share(miniAppLink("title", slug), item.title).catch(() => toast.error(t("states.error")))}>
        <Share2 className="size-4" />{t("detail.share")}
      </button>
      <ScreenshotGallery
        images={item.gallery.filter(
          (image) => image.kind === "screenshot" || image.kind === "backdrop",
        )}
      />
      {item.type === MediaType.Series && (
        <section className="sv-title-episodes mt-12">
          <h2 className="text-2xl font-semibold">{t("detail.episodes")}</h2>
          {episodes.isPending ? (
            <div className="mt-6 h-24 animate-pulse rounded-2xl bg-foreground/10" />
          ) : episodes.isError ? (
            <CatalogError retry={() => void episodes.refetch()} />
          ) : episodes.data?.length ? (
            <Tabs value={selectedSeason?.id ?? ""} onValueChange={(value) => setSeasonId(String(value))} className="mt-6">
              <TabsList aria-label={t("detail.chooseSeason")}>
                {episodes.data.map((season) => <TabsTrigger key={season.id} value={season.id}>
                  {t("detail.season", { number: formatNumber(season.number, lang) })}
                </TabsTrigger>)}
              </TabsList>
              {[selectedSeason]
                .filter((season) => season !== undefined)
                .map((season) => (
                  <TabsContent key={season.id} value={season.id}>
                    <h3 className="sv-title-season-heading mb-4 text-lg font-semibold text-[#c7baff]">
                      {t("detail.season", {
                        number: formatNumber(season.number, lang),
                      })}
                    </h3>
                    <div className="space-y-3">
                      {season.episodes.map((episode) => (
                        <button
                          key={episode.id}
                          type="button"
                          onClick={() => {
                            play(
                              `/watch/${encodeURIComponent(slug)}?episode=${encodeURIComponent(episode.id)}`,
                            );
                          }}
                          className="sv-title-episode flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left transition hover:border-[#6d4aff]/60 hover:bg-white/[0.08]"
                        >
                          {episode.gallery?.[0] ? (
                            <img
                              src={imageUrl(
                                episode.gallery[0].fileId,
                                "thumbnail",
                              )}
                              alt=""
                              loading="lazy"
                              className="sv-episode-still"
                            />
                          ) : (
                            <span className="sv-title-episode-placeholder grid size-11 shrink-0 place-items-center rounded-xl bg-[#6d4aff]/20 text-[#c4b5ff]">
                              ▶
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold break-words">
                              {formatNumber(episode.number, lang)}.{" "}
                              {episode.title}
                            </span>
                            {episode.description && (
                              <span className="sv-title-episode-description mt-1 block line-clamp-2 text-sm text-zinc-400">
                                {episode.description}
                              </span>
                            )}
                          </span>
                          {episode.durationSec && (
                            <span className="sv-title-episode-duration shrink-0 text-xs text-zinc-400">
                              {t("detail.minutes", {
                                number: formatNumber(
                                  Math.ceil(episode.durationSec / 60),
                                  lang,
                                ),
                              })}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </TabsContent>
                ))}
            </Tabs>
          ) : (
            <p className="mt-5 text-zinc-400">{t("detail.noEpisodes")}</p>
          )}
        </section>
      )}
      {item.people.length > 0 && (
        <section className="sv-title-section sv-title-people">
          <div className="sv-section-header"><h2>{t("detail.castCrew")}</h2>
            <div className="sv-row-arrows">
              <button type="button" onClick={() => castCarousel?.scrollPrev()} aria-label={t("rows.scrollBack")}><ChevronLeft size={18} /></button>
              <button type="button" onClick={() => castCarousel?.scrollNext()} aria-label={t("rows.scrollForward")}><ChevronRight size={18} /></button>
            </div>
          </div>
          <div ref={castViewport} className="overflow-hidden"><div className="sv-people-row">
            {item.people.map((credit) => (
              <div
                key={`${credit.person.id}-${credit.role}`}
                className="sv-person-card"
              >
                {credit.person.photoFileId ? (
                  <img
                    src={imageUrl(credit.person.photoFileId, "thumbnail")}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span aria-hidden="true">◉</span>
                )}
                <strong>{credit.person.name}</strong>
                <small>
                  {credit.characterName ||
                    t(
                      `detail.roles.${credit.role as "actor" | "director" | "writer"}`,
                    )}
                </small>
              </div>
            ))}
          </div></div>
        </section>
      )}
      {similar.data?.pages[0]?.items && (
        <div className="sv-title-section sv-title-similar">
          <PosterRow
            title={t("detail.moreLikeThis")}
            items={similar.data.pages[0].items.filter(
              (candidate) => candidate.id !== item.id,
            )}
            moreTo={
              item.genres[0]
                ? `/search?genreIds=${encodeURIComponent(item.genres[0].id)}`
                : "/movies"
            }
          />
        </div>
      )}
      <Dialog open={Boolean(trailerSrc)} onOpenChange={(value) => { if (!value) setTrailerSrc(null); }}>
        <DialogContent showCloseButton={false} aria-label={t("detail.trailer")}
          className="sv-public-lightbox sv-title-lightbox !max-w-[min(96vw,1000px)] border-0 bg-black p-2">
          <DialogTitle className="sr-only">{t("detail.trailer")}</DialogTitle>
          {trailerSrc && <video src={trailerSrc} controls autoPlay playsInline className="aspect-video w-full" />}
          <button type="button" onClick={() => setTrailerSrc(null)} aria-label={t("actions.close")}
            className="absolute right-4 top-4 rounded-full bg-black/70 p-2 text-white"><X size={18} /></button>
        </DialogContent>
      </Dialog>
    </main>
  );
}
