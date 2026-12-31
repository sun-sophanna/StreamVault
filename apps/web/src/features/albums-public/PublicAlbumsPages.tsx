import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import useEmblaCarousel from "embla-carousel-react";
import { decode } from "blurhash";
import { ChevronLeft, ChevronRight, Play, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { AlbumCollageGrid } from "../../components/media/AlbumCollageGrid";
import { streamUrl } from "../catalog/catalogUtils";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { AlbumLightbox } from "./AlbumLightbox";
import { AnimatedPhotoAlbum, type AlbumPhoto } from "./components/animated-photo-album";
import { AlbumViewSwitcher, type AlbumView } from "./components/AlbumViewSwitcher";
import { useAuth } from "../auth/AuthProvider";
import type {
  PublicAlbum,
  PublicAlbumItem,
  PublicModel,
} from "../albums/albumsApi";
import {
  usePublicAlbum,
  usePublicAlbumItems,
  usePublicAlbums,
  usePublicCategories,
  usePublicModel,
  usePublicModelItems,
  usePublicModels,
  usePublicModelsPage,
} from "../albums/hooks";

const gradients = [
  "from-violet-700 to-fuchsia-700",
  "from-blue-800 to-violet-700",
  "from-emerald-800 to-sky-800",
  "from-amber-800 to-rose-800",
];
const blurCache = new Map<string, string>();
function blurBackground(hash: string | null): string | undefined {
  if (!hash) return undefined;
  if (blurCache.has(hash)) return `url(${blurCache.get(hash)})`;
  try {
    const pixels = decode(hash, 24, 24);
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.putImageData(
      new ImageData(new Uint8ClampedArray(pixels), 24, 24),
      0,
      0,
    );
    const url = canvas.toDataURL();
    blurCache.set(hash, url);
    return `url(${url})`;
  } catch {
    return undefined;
  }
}
function useLanguage() {
  const { i18n } = useTranslation();
  return i18n.language.startsWith("en") ? "en" : "km";
}
function useLoadMore(fetch: () => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enabled || !ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) fetch();
      },
      { rootMargin: "500px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [fetch, enabled]);
  return ref;
}
function dateLabel(value: string, locale: string) {
  const days = Math.round((new Date(value).getTime() - Date.now()) / 86400000);
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    days,
    "day",
  );
}
function Avatar({
  src,
  name,
  index = 0,
  active = false,
  small = false,
}: {
  src: string | null;
  name: string;
  index?: number;
  active?: boolean;
  small?: boolean;
}) {
  return (
    <span
      className={`sv-album-avatar grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br font-semibold text-white ${small ? "size-10 text-base" : "size-16 text-xl"} ${gradients[index % gradients.length]} ${active ? "ring-[3px] ring-primary ring-offset-2 ring-offset-background" : ""}`}
    >
      {src ? (
        <img
          src={streamUrl(src)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
function AgeGate({
  open,
  onAccept,
  onClose,
}: {
  open: boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("albums");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("confirmAge")}</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={onAccept}>{t("enter")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
function useAgeGate() {
  const settings = useSiteSettings().albums;
  const [accepted, setAccepted] = useState(
    () => sessionStorage.getItem("albums.ageConfirmed") === "true",
  );
  const [pending, setPending] = useState<(() => void) | null>(null);
  const open = (album: PublicAlbum, action: () => void) => {
    if (settings.requireAgeGate && album.rating === "mature" && !accepted)
      setPending(() => action);
    else action();
  };
  const gate = (
    <AgeGate
      open={!!pending}
      onClose={() => setPending(null)}
      onAccept={() => {
        sessionStorage.setItem("albums.ageConfirmed", "true");
        setAccepted(true);
        pending?.();
        setPending(null);
      }}
    />
  );
  return {
    open,
    gate,
    blurred: (album: PublicAlbum) =>
      settings.requireAgeGate && album.rating === "mature" && !accepted,
  };
}
function AlbumCollage({
  album,
  blurred,
}: {
  album: PublicAlbum;
  blurred: boolean;
}) {
  const count = album.photoCount + album.videoCount;
  return (
    <AlbumCollageGrid
      items={album.previewItems}
      totalCount={count}
      getKey={(item) => item.id}
      getTileStyle={(item) => ({ backgroundImage: blurBackground(item.blurhash) })}
      renderTile={(item, index, hiddenCount) => (
        <>
          <img
            src={
              item.thumbnailUrl
                ? streamUrl(item.thumbnailUrl)
                : album.coverUrl
                  ? streamUrl(album.coverUrl)
                  : undefined
            }
            alt=""
            loading="lazy"
            className={`absolute inset-0 size-full object-cover ${blurred ? "blur-2xl" : ""}`}
          />
          {item.kind === "video" && !blurred && (
            <>
              <span className="absolute inset-0 grid place-items-center">
                <span className="sv-album-media-overlay grid size-11 place-items-center rounded-full bg-black/65 text-white">
                  <Play className="ml-0.5 size-5" fill="currentColor" />
                </span>
              </span>
              {item.durationSec && (
                <span className="sv-album-media-overlay absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs text-white">
                  {Math.floor(item.durationSec / 60)}:
                  {String(Math.floor(item.durationSec % 60)).padStart(2, "0")}
                </span>
              )}
            </>
          )}
          {index === 4 && hiddenCount > 0 && (
            <span className="sv-album-media-overlay absolute inset-0 grid place-items-center bg-black/55 text-2xl font-bold text-white">
              +{hiddenCount}
            </span>
          )}
        </>
      )}
      fallback={album.coverUrl && (
        <img
          src={streamUrl(album.coverUrl)}
          alt=""
          className={`size-full object-cover ${blurred ? "blur-2xl" : ""}`}
        />
      )}
    />
  );
}
function AlbumCard({ album }: { album: PublicAlbum }) {
  const { t, i18n } = useTranslation("albums");
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const age = useAgeGate();
  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="overflow-hidden rounded-[20px] border border-border/70 bg-card p-3 shadow-md transition-transform hover:-translate-y-1 sm:p-4"
    >
      <Link
        to={`/album/${album.slug}`}
        onClick={(event) => {
          if (age.blurred(album)) {
            event.preventDefault();
            age.open(album, () => void navigate(`/album/${album.slug}`));
          }
        }}
        className="group block rounded-[14px] focus-visible:outline-2 focus-visible:outline-primary"
      >
        <AlbumCollage album={album} blurred={age.blurred(album)} />
        <div className="mt-3 flex items-center gap-3">
          <Avatar
            src={album.model?.avatarUrl ?? null}
            name={album.model?.name ?? album.title}
            index={album.title.length}
            small
          />
          <div className="min-w-0 flex-1">
            <span className="line-clamp-2 text-lg font-bold leading-[1.6] text-card-foreground group-hover:text-primary">
              {album.title}
            </span>
            <p className="text-sm leading-[1.6] text-muted-foreground">
              {album.model?.name} ·{" "}
              {t("photoCount", { count: album.photoCount })} ·{" "}
              {t("videoCount", { count: album.videoCount })} ·{" "}
              {dateLabel(album.publishedAt, i18n.language)}
            </p>
          </div>
        </div>
      </Link>
      {age.gate}
    </motion.article>
  );
}

function ModelsCarousel({ models }: { models: PublicModel[] }) {
  const { t } = useTranslation("albums");
  const [viewport, embla] = useEmblaCarousel({
    align: "start",
    containScroll: "trimSnaps",
  });
  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{t("models")}</h2>
        <div className="flex items-center gap-2">
          <Link
            to="/models"
            className="text-sm font-semibold text-primary hover:underline"
          >
            {t("viewAll")}
          </Link>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            className="hidden rounded-full md:inline-flex"
            aria-label={t("previous")}
            onClick={() => embla?.scrollPrev()}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            className="hidden rounded-full md:inline-flex"
            aria-label={t("next")}
            onClick={() => embla?.scrollNext()}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <div
        ref={viewport}
        className="-mx-4 overflow-hidden px-4 sm:mx-0 sm:px-0"
      >
        <div className="flex touch-pan-y gap-4">
          {models.map((row, index) => (
            <Link
              to={`/model/${row.slug}`}
              key={row.id}
              className="flex w-[78px] shrink-0 flex-col items-center gap-2 text-center text-sm"
            >
              <Avatar src={row.avatarUrl} name={row.name} index={index} />
              <span className="line-clamp-1 w-full leading-[1.6]">
                {row.name}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AlbumsHomePage() {
  const { t } = useTranslation("albums");
  const lang = useLanguage();
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const categories = usePublicCategories(lang);
  const models = usePublicModels(lang);
  const albums = usePublicAlbums({ category: category || undefined, lang });
  const list = albums.data?.pages.flatMap((page) => page.items) ?? [];
  const sentinel = useLoadMore(() => {
    void albums.fetchNextPage();
  }, !!albums.hasNextPage && !albums.isFetchingNextPage);
  return (
    <main className="mx-auto max-w-[1200px] space-y-6 px-4 pb-28 pt-7 sm:pt-10">
      <header>
        <h1 className="text-[26px] font-extrabold leading-[1.6] sm:text-4xl">
          {t("albums")}
        </h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <nav
        aria-label={t("categories")}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Button
          className="shrink-0 rounded-full"
          variant={!category ? "default" : "outline"}
          onClick={() => setParams({})}
        >
          {t("all")}
        </Button>
        {categories.data?.map((row) => (
          <Button
            className="shrink-0 rounded-full"
            key={row.id}
            variant={category === row.slug ? "default" : "outline"}
            onClick={() => setParams({ category: row.slug })}
          >
            {row.name}
          </Button>
        ))}
      </nav>
      <ModelsCarousel models={models.data ?? []} />
      {models.isPending && (
        <div className="flex gap-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="size-16 shrink-0 rounded-full" />
          ))}
        </div>
      )}
      <section>
        <h2 className="mb-4 text-2xl font-bold">{t("latest")}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((row) => (
            <AlbumCard key={row.id} album={row} />
          ))}
          {albums.isPending &&
            Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="aspect-[1.25] rounded-[20px]" />
            ))}
          {albums.isError && (
            <div
              role="alert"
              className="space-y-3 rounded-xl border p-6 text-center"
            >
              <p>{t("loadError")}</p>
              <Button onClick={() => void albums.refetch()}>
                {t("retry")}
              </Button>
            </div>
          )}
          {!albums.isPending && !albums.isError && !list.length && (
            <p className="rounded-xl border p-8 text-center text-muted-foreground">
              {t("empty")}
            </p>
          )}
          <div ref={sentinel} className="col-span-full h-px" />
          {albums.isFetchingNextPage && (
            <Skeleton className="aspect-video rounded-[20px]" />
          )}
          {!albums.hasNextPage && !!list.length && (
            <p className="col-span-full text-center text-sm text-muted-foreground">
              {t("end")}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

export function AlbumsModelPage() {
  const { slug = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = useLanguage();
  const { t } = useTranslation("albums");
  const model = usePublicModel(slug, lang);
  const albums = usePublicAlbums({ model: slug, lang });
  const [tab, setTab] = useState("albums");
  const [bioExpanded, setBioExpanded] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const rows = albums.data?.pages.flatMap((page) => page.items) ?? [];
  const modelMedia = usePublicModelItems(
    slug,
    tab === "videos" ? "video" : "image",
    lang,
    tab !== "albums" && !!user,
  );
  const media = modelMedia.data?.pages.flatMap((page) => page.items) ?? [];
  const albumSentinel = useLoadMore(
    () => {
      void albums.fetchNextPage();
    },
    tab === "albums" && !!albums.hasNextPage && !albums.isFetchingNextPage,
  );
  const mediaSentinel = useLoadMore(
    () => {
      void modelMedia.fetchNextPage();
    },
    tab !== "albums" &&
      !!modelMedia.hasNextPage &&
      !modelMedia.isFetchingNextPage,
  );
  if (tab !== "albums" && !user)
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-28 pt-5">
      <Link
        to="/albums"
        className="inline-flex items-center gap-1 text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        {t("back")}
      </Link>
      {model.isError && <p role="alert">{t("loadError")}</p>}
      {model.data && (
        <>
          <div className="relative mt-5 h-44 overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-800 to-violet-600 sm:h-64">
            {model.data.coverUrl && (
              <img
                src={streamUrl(model.data.coverUrl)}
                alt=""
                className="size-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-background/75 via-transparent to-transparent" />
          </div>
          <div className="-mt-8 relative flex items-end gap-4 px-3">
            <Avatar src={model.data.avatarUrl} name={model.data.name} active />
            <div>
              <h1 className="text-2xl font-bold">{model.data.name}</h1>
              <p className="text-sm text-muted-foreground">
                {t("albumCount", { count: model.data.albumCount })} ·{" "}
                {t("photoCount", { count: model.data.photoCount ?? 0 })} ·{" "}
                {t("videoCount", { count: model.data.videoCount ?? 0 })}
              </p>
            </div>
          </div>
          {model.data.bio && (
            <div className="mt-4 text-sm leading-[1.6]">
              <p
                className={
                  bioExpanded
                    ? "whitespace-pre-line"
                    : "line-clamp-3 whitespace-pre-line"
                }
              >
                {model.data.bio}
              </p>
              {model.data.bio.length > 180 && (
                <Button
                  variant="link"
                  size="sm"
                  className="px-0"
                  onClick={() => setBioExpanded((value) => !value)}
                >
                  {t(bioExpanded ? "showLess" : "showMore")}
                </Button>
              )}
            </div>
          )}
          {rows.some((row) => row.categories.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                ...new Map(
                  rows
                    .flatMap((row) => row.categories)
                    .map((category) => [category.id, category]),
                ).values(),
              ].map((category) => (
                <Link
                  key={category.id}
                  to={`/category/${category.slug}`}
                  className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-6 flex gap-2">
            {(["albums", "photos", "videos"] as const).map((value) => (
              <Button
                key={value}
                className="rounded-full"
                variant={tab === value ? "default" : "outline"}
                onClick={() => {
                  if (value !== "albums" && !user) {
                    navigate("/login", { state: { from: location.pathname } });
                    return;
                  }
                  setViewer(null);
                  setTab(value);
                }}
              >
                {t(value)}
              </Button>
            ))}
          </div>
          {tab === "albums" ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((row) => (
                <AlbumCard key={row.id} album={row} />
              ))}
              <div ref={albumSentinel} />
              {albums.isFetchingNextPage && (
                <Skeleton className="aspect-video rounded-xl" />
              )}
            </div>
          ) : (
            <div className="mt-5 columns-2 gap-[6px] md:columns-3 xl:columns-4 2xl:columns-5">
              {media.map((item, index) => (
                <button
                  type="button"
                  onClick={() => setViewer(index)}
                  key={item.id}
                  aria-label={`${item.albumTitle} ${index + 1}`}
                  className="relative mb-[6px] block w-full break-inside-avoid overflow-hidden rounded-xl bg-muted text-left focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <img
                    src={
                      item.thumbnailUrl
                        ? streamUrl(item.thumbnailUrl)
                        : undefined
                    }
                    alt={item.caption || item.albumTitle}
                    loading="lazy"
                    className="w-full object-cover"
                    style={{
                      aspectRatio:
                        item.width && item.height
                          ? `${item.width}/${item.height}`
                          : "3/4",
                      backgroundImage: blurBackground(item.blurhash),
                    }}
                  />
                  {item.kind === "video" && (
                    <span className="absolute inset-0 grid place-items-center">
                      <Play
                        className="sv-album-media-overlay size-8 rounded-full bg-black/65 p-2 text-white"
                        fill="currentColor"
                      />
                    </span>
                  )}
                </button>
              ))}
              {modelMedia.isPending &&
                Array.from({ length: 6 }, (_, index) => (
                  <Skeleton key={index} className="aspect-[3/4] rounded-xl" />
                ))}
              <div ref={mediaSentinel} />
              {modelMedia.isFetchingNextPage && (
                <Skeleton className="aspect-[3/4] rounded-xl" />
              )}
            </div>
          )}
          {tab !== "albums" && modelMedia.isError && (
            <div role="alert" className="mt-4">
              <p>{t("loadError")}</p>
              <Button onClick={() => void modelMedia.refetch()}>
                {t("retry")}
              </Button>
            </div>
          )}
          {viewer !== null && tab !== "albums" && user && (
            <AlbumLightbox
              items={media}
              initial={viewer}
              title={model.data.name}
              close={() => setViewer(null)}
              hasMore={
                !!modelMedia.hasNextPage && !modelMedia.isFetchingNextPage
              }
              loadMore={() => void modelMedia.fetchNextPage()}
            />
          )}
        </>
      )}
    </main>
  );
}
export function AlbumsModelsPage() {
  const { t } = useTranslation("albums");
  const lang = useLanguage();
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const [input, setInput] = useState(params.get("q") ?? "");
  const [search, setSearch] = useState(input);
  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(input.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [input]);
  const categories = usePublicCategories(lang);
  const models = usePublicModelsPage({
    lang,
    q: search || undefined,
    category: category || undefined,
  });
  const rows = models.data?.pages.flatMap((page) => page.items) ?? [];
  const sentinel = useLoadMore(() => {
    void models.fetchNextPage();
  }, !!models.hasNextPage && !models.isFetchingNextPage);
  return (
    <main className="mx-auto max-w-[1200px] space-y-5 px-4 pb-28 pt-7">
      <h1 className="text-3xl font-bold">{t("models")}</h1>
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setParams(
              (old) => {
                const next = new URLSearchParams(old);
                if (event.target.value.trim())
                  next.set("q", event.target.value.trim());
                else next.delete("q");
                return next;
              },
              { replace: true },
            );
          }}
          aria-label={t("searchModels")}
          placeholder={t("searchModels")}
          className="pl-9"
        />
      </div>
      <nav
        aria-label={t("categories")}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Button
          size="sm"
          className="shrink-0 rounded-full"
          variant={!category ? "default" : "outline"}
          onClick={() =>
            setParams((old) => {
              const next = new URLSearchParams(old);
              next.delete("category");
              return next;
            })
          }
        >
          {t("all")}
        </Button>
        {categories.data?.map((row) => (
          <Button
            size="sm"
            key={row.id}
            className="shrink-0 rounded-full"
            variant={category === row.slug ? "default" : "outline"}
            onClick={() =>
              setParams((old) => {
                const next = new URLSearchParams(old);
                next.set("category", row.slug);
                return next;
              })
            }
          >
            {row.name}
          </Button>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {rows.map((row, index) => (
          <Link
            to={`/model/${row.slug}`}
            key={row.id}
            className="group overflow-hidden rounded-2xl border bg-card text-center transition-transform hover:-translate-y-1"
          >
            <div className="relative aspect-[4/3] bg-gradient-to-br from-indigo-800 to-violet-600">
              {row.coverUrl && (
                <img
                  src={streamUrl(row.coverUrl)}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              )}
            </div>
            <div className="-mt-8 relative flex flex-col items-center gap-1 px-2 pb-3">
              <Avatar src={row.avatarUrl} name={row.name} index={index} />
              <span className="line-clamp-2 text-sm font-semibold leading-[1.6]">
                {row.name}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("albumCount", { count: row.albumCount })}
              </span>
            </div>
          </Link>
        ))}
      </div>
      {models.isPending && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="aspect-[3/4] rounded-2xl" />
          ))}
        </div>
      )}
      {models.isError && (
        <div role="alert" className="rounded-xl border p-5">
          <p>{t("loadError")}</p>
          <Button onClick={() => void models.refetch()}>{t("retry")}</Button>
        </div>
      )}
      {!models.isPending && !models.isError && !rows.length && (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">
          {t("noModelsFound")}
        </p>
      )}
      <div ref={sentinel} />
      {models.isFetchingNextPage && <Skeleton className="h-40 rounded-xl" />}
    </main>
  );
}
export function AlbumsCategoryPage() {
  const { slug = "" } = useParams();
  const lang = useLanguage();
  const { t } = useTranslation("albums");
  const categories = usePublicCategories(lang);
  const models = usePublicModelsPage({ lang, category: slug });
  const albums = usePublicAlbums({ category: slug, lang });
  const list = albums.data?.pages.flatMap((page) => page.items) ?? [];
  const sentinel = useLoadMore(() => {
    void albums.fetchNextPage();
  }, !!albums.hasNextPage && !albums.isFetchingNextPage);
  return (
    <main className="mx-auto max-w-[1200px] space-y-5 px-4 pb-28 pt-7">
      <Link
        to="/albums"
        className="inline-flex items-center gap-1 text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        {t("back")}
      </Link>
      <h1 className="text-3xl font-bold">
        {categories.data?.find((row) => row.slug === slug)?.name ?? t("albums")}
      </h1>
      <nav
        aria-label={t("categories")}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Button
          size="sm"
          className="shrink-0 rounded-full"
          variant="outline"
          render={<Link to="/albums" />}
        >
          {t("all")}
        </Button>
        {categories.data?.map((row) => (
          <Button
            size="sm"
            key={row.id}
            className="shrink-0 rounded-full"
            variant={row.slug === slug ? "default" : "outline"}
            render={<Link to={`/category/${row.slug}`} />}
          >
            {row.name}
          </Button>
        ))}
      </nav>
      <ModelsCarousel
        models={models.data?.pages.flatMap((page) => page.items) ?? []}
      />
      <h2 className="text-2xl font-bold">{t("latest")}</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((row) => (
          <AlbumCard album={row} key={row.id} />
        ))}
      </div>
      <div ref={sentinel} />
      {albums.isFetchingNextPage && (
        <Skeleton className="aspect-video rounded-xl" />
      )}
      {!albums.isPending && !list.length && (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
      {albums.isError && (
        <div role="alert">
          <p>{t("loadError")}</p>
          <Button onClick={() => void albums.refetch()}>{t("retry")}</Button>
        </div>
      )}
    </main>
  );
}
export function AlbumDetailPage() {
  const { slug = "" } = useParams();
  const { user, status } = useAuth();
  const location = useLocation();
  const lang = useLanguage();
  const { t } = useTranslation("albums");
  const album = usePublicAlbum(slug, lang);
  const [params, setParams] = useSearchParams();
  const type =
    params.get("type") === "image" || params.get("type") === "video"
      ? params.get("type")!
      : "all";
  const items = usePublicAlbumItems(slug, type, lang, !!user);
  const rows = items.data?.pages.flatMap((page) => page.items) ?? [];
  const [viewer, setViewer] = useState<number | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const settings = useSiteSettings().albums;
  const urlView = params.get("view");
  const storedView = (() => { try { return localStorage.getItem("albums.view"); } catch { return null; } })();
  const view: AlbumView = urlView === "grid" || urlView === "stack" ? urlView : storedView === "grid" || storedView === "stack" ? storedView : settings.defaultView ?? "grid";
  useEffect(() => { try { localStorage.setItem("albums.view", view); } catch { /* private browsing */ } }, [view]);
  const [ageAccepted, setAgeAccepted] = useState(
    () => sessionStorage.getItem("albums.ageConfirmed") === "true",
  );
  const guarded =
    !!album.data &&
    settings.requireAgeGate &&
    album.data.rating === "mature" &&
    !ageAccepted;
  const sentinel = useLoadMore(() => {
    if (!guarded) void items.fetchNextPage();
  }, !!items.hasNextPage && !items.isFetchingNextPage);
  const total = (album.data?.photoCount ?? 0) + (album.data?.videoCount ?? 0);
  const stackItems: AlbumPhoto[] = rows.map((row) => ({
    id: row.id,
    src: streamUrl(row.kind === "video" ? (row.thumbnailUrl ?? "") : row.previewUrl),
    thumbSrc: row.thumbnailUrl ? streamUrl(row.thumbnailUrl) : undefined,
    previewSrc: streamUrl(row.kind === "video" ? (row.thumbnailUrl ?? "") : (row.largeUrl ?? row.previewUrl)),
    width: row.width && row.height ? row.width : 4,
    height: row.width && row.height ? row.height : 3,
    alt: row.caption || album.data?.title || "",
    blurhash: row.blurhash ?? undefined,
    type: row.kind,
    durationSec: row.durationSec ?? undefined,
    videoSrc: row.kind === "video" ? streamUrl(row.previewUrl) : undefined,
  }));
  if (status === "loading") return <main className="mx-auto max-w-[1200px] px-4 pt-5"><Skeleton className="h-44 rounded-xl" /></main>;
  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(from)}`} replace state={{ from }} />;
  }
  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-28 pt-5">
      <Link
        to="/albums"
        className="inline-flex items-center gap-1 text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        {t("back")}
      </Link>
      {album.isError && (
        <p role="alert" className="mt-8">
          {t("loadError")}
        </p>
      )}
      {album.isPending && <Skeleton className="mt-8 h-44 rounded-xl" />}
      {album.data && (
        <>
          <h1 className="mt-5 text-3xl font-extrabold leading-[1.6]">
            {album.data.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Avatar
              src={album.data.model?.avatarUrl ?? null}
              name={album.data.model?.name ?? album.data.title}
              small
            />
            <p className="text-sm leading-[1.6] text-muted-foreground">
              <Link
                to={`/model/${album.data.model?.slug}`}
                className="font-semibold text-foreground"
              >
                {album.data.model?.name}
              </Link>{" "}
              · {t("photoCount", { count: album.data.photoCount })} ·{" "}
              {t("videoCount", { count: album.data.videoCount })} ·{" "}
              {dateLabel(album.data.publishedAt, lang)}
            </p>
          </div>
          {!!album.data.categories.length && (
            <div className="mt-3 flex flex-wrap gap-2">
              {album.data.categories.map((category) => (
                <Link
                  key={category.id}
                  to={`/category/${category.slug}`}
                  className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}
          {album.data.description && (
            <div className="mt-4 text-sm leading-[1.6] text-muted-foreground">
              <p
                className={
                  descriptionExpanded
                    ? "whitespace-pre-line"
                    : "line-clamp-3 whitespace-pre-line"
                }
              >
                {album.data.description}
              </p>
              {album.data.description.length > 180 && (
                <Button
                  variant="link"
                  size="sm"
                  className="px-0"
                  onClick={() => setDescriptionExpanded((value) => !value)}
                >
                  {t(descriptionExpanded ? "showLess" : "showMore")}
                </Button>
              )}
            </div>
          )}
          <div className="-mx-4 mt-6 flex items-center justify-between gap-3 px-4 pb-3">
          <div className="flex min-w-0 gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(["all", "image", "video"] as const).map((value) => (
              <Button
                key={value}
                className="shrink-0 rounded-full"
                variant={type === value ? "default" : "outline"}
                onClick={() => {
                  setViewer(null);
                  setParams((old) => { const next = new URLSearchParams(old); if (value === "all") next.delete("type"); else next.set("type", value); return next; });
                }}
              >
                {value === "all"
                  ? t("allItems", { count: total })
                  : value === "image"
                    ? t("photosItems", { count: album.data!.photoCount })
                    : t("videosItems", { count: album.data!.videoCount })}
              </Button>
            ))}
          </div>
          <AlbumViewSwitcher value={view} onChange={(nextView) => setParams((old) => { const next = new URLSearchParams(old); next.set("view", nextView); return next; })} />
          </div>
          {view === "stack" ? <AnimatedPhotoAlbum
            albumId={album.data.id}
            title={album.data.title}
            items={stackItems}
            totalCount={type === "image" ? album.data.photoCount : type === "video" ? album.data.videoCount : total}
            isLoading={items.isPending}
            hasMore={!!items.hasNextPage && !items.isFetchingNextPage && !guarded}
            onLoadMore={() => { if (!guarded) void items.fetchNextPage(); }}
            className={guarded ? "pointer-events-none blur-2xl" : undefined}
          /> : <div className="columns-2 gap-[6px] md:columns-3 xl:columns-4 2xl:columns-5">
            {rows.map((row, index) => (
              <AlbumDetailTile
                key={row.id}
                item={row}
                index={index}
                title={album.data!.title}
                onOpen={() => setViewer(index)}
                blurred={guarded}
              />
            ))}
          </div>}
          {view === "grid" && <div ref={sentinel} />}
          {items.isFetchingNextPage && (
            <p className="py-5 text-center text-muted-foreground">
              {t("loadingMore")}
            </p>
          )}
          {!items.isPending && !rows.length && (
            <p className="py-10 text-center text-muted-foreground">
              {t("empty")}
            </p>
          )}
          {items.isError && (
            <div role="alert" className="py-6 text-center">
              <p>{t("loadError")}</p>
              <Button onClick={() => void items.refetch()}>{t("retry")}</Button>
            </div>
          )}
          {viewer !== null && !guarded && (
            <AlbumLightbox
              items={rows}
              initial={viewer}
              title={album.data.title}
              close={() => setViewer(null)}
              hasMore={!!items.hasNextPage && !items.isFetchingNextPage}
              loadMore={() => void items.fetchNextPage()}
            />
          )}
          <AgeGate
            open={guarded}
            onAccept={() => {
              sessionStorage.setItem("albums.ageConfirmed", "true");
              setAgeAccepted(true);
            }}
            onClose={() => window.history.back()}
          />
        </>
      )}
    </main>
  );
}
function AlbumDetailTile({
  item,
  index,
  title,
  onOpen,
  blurred,
}: {
  item: PublicAlbumItem;
  index: number;
  title: string;
  onOpen: () => void;
  blurred: boolean;
}) {
  const { t } = useTranslation("albums");
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${title} ${index + 1}`}
      className="group relative mb-[6px] block w-full break-inside-avoid overflow-hidden rounded-xl bg-muted bg-cover text-left focus-visible:outline-2 focus-visible:outline-primary [content-visibility:auto]"
      style={{ backgroundImage: blurBackground(item.blurhash) }}
    >
      <img
        src={item.thumbnailUrl ? streamUrl(item.thumbnailUrl) : undefined}
        alt={item.caption || title}
        loading="lazy"
        className={`w-full object-cover ${blurred ? "blur-2xl" : ""}`}
        style={{
          aspectRatio:
            item.width && item.height ? `${item.width}/${item.height}` : "3/4",
        }}
      />
      {item.kind === "video" && !blurred && (
        <>
          <span className="absolute inset-0 grid place-items-center">
            <span className="sv-album-media-overlay grid size-11 place-items-center rounded-full bg-black/65 text-white">
              <Play className="size-5" fill="currentColor" />
            </span>
          </span>
          <span className="sv-album-media-overlay absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white">
            {item.durationSec
              ? `${Math.floor(item.durationSec / 60)}:${String(Math.floor(item.durationSec % 60)).padStart(2, "0")}`
              : t("video")}
          </span>
        </>
      )}
    </button>
  );
}
