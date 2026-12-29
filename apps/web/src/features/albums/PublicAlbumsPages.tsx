import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { decode } from "blurhash";
import { ChevronLeft, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { streamUrl } from "../catalog/catalogUtils";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { albumLayout } from "../catalog/timelineLayout";
import { AlbumLightbox } from "./AlbumLightbox";
import type { PublicAlbum, PublicAlbumItem } from "./albumsApi";
import {
  usePublicAlbum,
  usePublicAlbumItems,
  usePublicAlbums,
  usePublicCategories,
  usePublicModel,
  usePublicModelItems,
  usePublicModels,
} from "./hooks";

const gradients = [
  "from-violet-600 to-pink-500",
  "from-blue-800 to-violet-600",
  "from-emerald-800 to-sky-800",
  "from-amber-800 to-rose-700",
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
}: {
  src: string | null;
  name: string;
  index?: number;
  active?: boolean;
}) {
  return (
    <span
      className={`grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br text-xl font-semibold text-white ${gradients[index % gradients.length]} ${active ? "ring-[3px] ring-primary ring-offset-2 ring-offset-background" : ""}`}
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
  onOpen,
  blurred,
}: {
  album: PublicAlbum;
  onOpen: (index: number) => void;
  blurred: boolean;
}) {
  const { t } = useTranslation("albums");
  const count = album.photoCount + album.videoCount;
  const layout = albumLayout(count);
  const items = album.previewItems.slice(0, layout.visible);
  const grid = {
    single: "grid-cols-1 aspect-video",
    pair: "grid-cols-2 aspect-video",
    triple: "grid-cols-3 grid-rows-2 aspect-[16/10]",
    quad: "grid-cols-2 grid-rows-2 aspect-[16/10]",
    mosaic: "grid-cols-6 grid-rows-2 aspect-[16/10]",
  }[layout.kind];
  return (
    <div
      className={`grid gap-[3px] overflow-hidden rounded-2xl bg-muted ${grid}`}
    >
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onOpen(index)}
          aria-label={`${t(item.kind === "video" ? "video" : "photo")} ${index + 1}`}
          className={`relative min-w-0 overflow-hidden bg-muted bg-cover focus-visible:outline-2 focus-visible:outline-primary ${layout.kind === "triple" && index === 0 ? "col-span-2 row-span-2" : layout.kind === "mosaic" ? (index < 2 ? "col-span-3" : "col-span-2") : ""}`}
          style={{ backgroundImage: blurBackground(item.blurhash) }}
        >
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
                <span className="grid size-11 place-items-center rounded-full bg-black/65 text-white">
                  <Play className="ml-0.5 size-5" fill="currentColor" />
                </span>
              </span>
              {item.durationSec && (
                <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs text-white">
                  {Math.floor(item.durationSec / 60)}:
                  {String(Math.floor(item.durationSec % 60)).padStart(2, "0")}
                </span>
              )}
            </>
          )}
          {index === 4 && layout.hidden > 0 && (
            <span className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-bold text-white">
              +{layout.hidden}
            </span>
          )}
        </button>
      ))}
      {!items.length && album.coverUrl && (
        <img
          src={streamUrl(album.coverUrl)}
          alt=""
          className={`size-full object-cover ${blurred ? "blur-2xl" : ""}`}
        />
      )}
    </div>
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
      className="overflow-hidden rounded-[20px] border border-border/70 bg-card p-3 shadow-md sm:p-4"
    >
      <AlbumCollage
        album={album}
        blurred={age.blurred(album)}
        onOpen={() =>
          age.open(album, () => void navigate(`/album/${album.slug}`))
        }
      />
      <div className="mt-3 flex items-center gap-3">
        <Link to={album.model ? `/model/${album.model.slug}` : "#"}>
          <Avatar
            src={album.model?.avatarUrl ?? null}
            name={album.model?.name ?? album.title}
            index={album.title.length}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            to={`/album/${album.slug}`}
            className="line-clamp-1 text-lg font-bold leading-[1.6] hover:text-primary"
          >
            {album.title}
          </Link>
          <p className="text-sm leading-[1.6] text-muted-foreground">
            {album.model?.name} · {t("photoCount", { count: album.photoCount })}{" "}
            · {t("videoCount", { count: album.videoCount })} ·{" "}
            {dateLabel(album.publishedAt, i18n.language)}
          </p>
        </div>
      </div>
      {age.gate}
    </motion.article>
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
    <main className="mx-auto max-w-[720px] space-y-6 px-4 pb-28 pt-7 sm:pt-10">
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
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{t("models")}</h2>
          <Link to="/models" className="text-sm text-primary hover:underline">
            {t("all")}
          </Link>
        </div>
        <div className="-mx-4 flex gap-5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {models.data?.map((row, index) => (
            <Link
              to={`/model/${row.slug}`}
              key={row.id}
              className="flex w-[78px] shrink-0 flex-col items-center gap-2 text-center text-sm"
            >
              <Avatar src={row.avatarUrl} name={row.name} index={index} />
              <span className="line-clamp-1 w-full">{row.name}</span>
            </Link>
          ))}
          {models.isPending &&
            Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="size-16 shrink-0 rounded-full" />
            ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-2xl font-bold">{t("latest")}</h2>
        <div className="space-y-4">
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
          <div ref={sentinel} />
          {albums.isFetchingNextPage && (
            <Skeleton className="aspect-video rounded-[20px]" />
          )}
          {!albums.hasNextPage && !!list.length && (
            <p className="text-center text-sm text-muted-foreground">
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
  const lang = useLanguage();
  const { t } = useTranslation("albums");
  const model = usePublicModel(slug, lang);
  const albums = usePublicAlbums({ model: slug, lang });
  const [tab, setTab] = useState("albums");
  const rows = albums.data?.pages.flatMap((page) => page.items) ?? [];
  const modelMedia = usePublicModelItems(
    slug,
    tab === "videos" ? "video" : "image",
    lang,
    tab !== "albums",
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
  return (
    <main className="mx-auto max-w-[720px] px-4 pb-28 pt-5">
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
          <div className="relative mt-5 h-40 overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-800 to-violet-600 sm:h-56">
            {model.data.coverUrl && (
              <img
                src={streamUrl(model.data.coverUrl)}
                alt=""
                className="size-full object-cover"
              />
            )}
          </div>
          <div className="-mt-8 relative flex items-end gap-4 px-3">
            <Avatar src={model.data.avatarUrl} name={model.data.name} active />
            <div>
              <h1 className="text-2xl font-bold">{model.data.name}</h1>
              <p className="text-sm text-muted-foreground">
                {model.data.albumCount} {t("albums")}
              </p>
            </div>
          </div>
          <p className="mt-4 whitespace-pre-line leading-[1.6]">
            {model.data.bio}
          </p>
          <div className="mt-6 flex gap-2">
            {(["albums", "photos", "videos"] as const).map((value) => (
              <Button
                key={value}
                className="rounded-full"
                variant={tab === value ? "default" : "outline"}
                onClick={() => setTab(value)}
              >
                {t(value)}
              </Button>
            ))}
          </div>
          {tab === "albums" ? (
            <div className="mt-5 space-y-4">
              {rows.map((row) => (
                <AlbumCard key={row.id} album={row} />
              ))}
              <div ref={albumSentinel} />
              {albums.isFetchingNextPage && (
                <Skeleton className="aspect-video rounded-xl" />
              )}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((item) => (
                <Link
                  to={`/album/${item.albumSlug}`}
                  key={item.id}
                  className="relative aspect-[3/4] overflow-hidden rounded-xl bg-muted"
                >
                  <img
                    src={
                      item.thumbnailUrl
                        ? streamUrl(item.thumbnailUrl)
                        : undefined
                    }
                    alt={item.caption || item.albumTitle}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                  {item.kind === "video" && (
                    <span className="absolute inset-0 grid place-items-center">
                      <Play
                        className="size-8 rounded-full bg-black/65 p-2 text-white"
                        fill="currentColor"
                      />
                    </span>
                  )}
                </Link>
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
        </>
      )}
    </main>
  );
}
export function AlbumsModelsPage() {
  const { t } = useTranslation("albums");
  const lang = useLanguage();
  const models = usePublicModels(lang);
  return (
    <main className="mx-auto max-w-[720px] space-y-5 px-4 pb-28 pt-7">
      <h1 className="text-3xl font-bold">{t("models")}</h1>
      <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
        {models.data?.map((row, index) => (
          <Link
            to={`/model/${row.slug}`}
            key={row.id}
            className="flex flex-col items-center gap-2 text-center"
          >
            <Avatar src={row.avatarUrl} name={row.name} index={index} />
            <span className="line-clamp-2 text-sm">{row.name}</span>
          </Link>
        ))}
      </div>
      {models.isPending && <Skeleton className="h-40 rounded-xl" />}
    </main>
  );
}
export function AlbumsCategoryPage() {
  const { slug = "" } = useParams();
  const lang = useLanguage();
  const { t } = useTranslation("albums");
  const categories = usePublicCategories(lang);
  const albums = usePublicAlbums({ category: slug, lang });
  const list = albums.data?.pages.flatMap((page) => page.items) ?? [];
  const sentinel = useLoadMore(() => {
    void albums.fetchNextPage();
  }, !!albums.hasNextPage && !albums.isFetchingNextPage);
  return (
    <main className="mx-auto max-w-[720px] space-y-5 px-4 pb-28 pt-7">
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
      {list.map((row) => (
        <AlbumCard album={row} key={row.id} />
      ))}
      <div ref={sentinel} />
      {albums.isFetchingNextPage && (
        <Skeleton className="aspect-video rounded-xl" />
      )}
      {!albums.isPending && !list.length && (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
    </main>
  );
}
export function AlbumDetailPage() {
  const { slug = "" } = useParams();
  const lang = useLanguage();
  const { t } = useTranslation("albums");
  const album = usePublicAlbum(slug, lang);
  const [type, setType] = useState("all");
  const items = usePublicAlbumItems(slug, type, lang);
  const rows = items.data?.pages.flatMap((page) => page.items) ?? [];
  const [viewer, setViewer] = useState<number | null>(null);
  const settings = useSiteSettings().albums;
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
  return (
    <main className="mx-auto max-w-[760px] px-4 pb-28 pt-5">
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
          <div className="mt-3 flex items-center gap-3">
            <Avatar
              src={album.data.model?.avatarUrl ?? null}
              name={album.data.model?.name ?? album.data.title}
            />
            <p className="text-sm text-muted-foreground">
              <Link
                to={`/model/${album.data.model?.slug}`}
                className="font-semibold text-foreground"
              >
                {album.data.model?.name}
              </Link>{" "}
              · {t("photoCount", { count: album.data.photoCount })} ·{" "}
              {t("videoCount", { count: album.data.videoCount })}
            </p>
          </div>
          {album.data.description && (
            <p className="mt-4 whitespace-pre-line leading-[1.6] text-muted-foreground">
              {album.data.description}
            </p>
          )}
          <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(["all", "image", "video"] as const).map((value) => (
              <Button
                key={value}
                className="shrink-0 rounded-full"
                variant={type === value ? "default" : "outline"}
                onClick={() => setType(value)}
              >
                {value === "all"
                  ? t("allItems", { count: total })
                  : value === "image"
                    ? t("photosItems", { count: album.data!.photoCount })
                    : t("videosItems", { count: album.data!.videoCount })}
              </Button>
            ))}
          </div>
          <div className="columns-2 gap-3">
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
          </div>
          <div ref={sentinel} />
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
          {viewer !== null && !guarded && (
            <AlbumLightbox
              items={rows}
              initial={viewer}
              title={album.data.title}
              close={() => setViewer(null)}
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
      className="group relative mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl bg-muted bg-cover text-left focus-visible:outline-2 focus-visible:outline-primary [content-visibility:auto]"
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
            <span className="grid size-11 place-items-center rounded-full bg-black/65 text-white">
              <Play className="size-5" fill="currentColor" />
            </span>
          </span>
          <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white">
            {item.durationSec
              ? `${Math.floor(item.durationSec / 60)}:${String(Math.floor(item.durationSec % 60)).padStart(2, "0")}`
              : t("video")}
          </span>
        </>
      )}
    </button>
  );
}
