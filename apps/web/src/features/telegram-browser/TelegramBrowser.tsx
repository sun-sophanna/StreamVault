import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AxiosError } from "axios";
import {
  Archive,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Film,
  Folder,
  Hash,
  ListTree,
  LoaderCircle,
  MessagesSquare,
  Play,
  Search,
  X,
} from "lucide-react";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
} from "@vidstack/react/player/layouts/default";
import type { DefaultLayoutTranslations } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { Button } from "../../components/ui/button";
import { AlbumCollageGrid } from "../../components/media/AlbumCollageGrid";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Skeleton } from "../../components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../../components/ui/sheet";
import { useFolders } from "../files/api/hooks";
import {
  useTelegramAdd,
  useTelegramChats,
  useTelegramCreateMedia,
  useTelegramFolders,
  useTelegramJob,
  useTelegramLinks,
  useTelegramMedia,
  useTelegramPlayback,
  useTelegramTopics,
} from "./api/hooks";
import type {
  TelegramChat,
  TelegramEntry,
  TelegramMediaItem,
  TelegramItemRef,
  TelegramTopic,
} from "./api/telegramBrowserApi";

const keyOf = (item: TelegramItemRef) => `${item.chatId}:${item.messageId}`;
const entryItems = (entry: TelegramEntry): TelegramMediaItem[] =>
  entry.type === "album" ? entry.items : entry.type === "media" ? [entry] : [];
type MediaEntry = Exclude<TelegramEntry, { type: "divider" }>;
type MediaRow =
  | { type: "divider"; entry: Extract<TelegramEntry, { type: "divider" }> }
  | { type: "media"; entries: MediaEntry[] };
function splitMediaRows(entries: TelegramEntry[]): MediaRow[] {
  const rows: MediaRow[] = [];
  let mediaEntries: MediaEntry[] = [];
  for (const entry of entries) {
    if (entry.type === "divider") {
      if (mediaEntries.length) rows.push({ type: "media", entries: mediaEntries });
      rows.push({ type: "divider", entry });
      mediaEntries = [];
    } else {
      mediaEntries.push(entry);
    }
  }
  if (mediaEntries.length) rows.push({ type: "media", entries: mediaEntries });
  return rows;
}
const colors = [
  "bg-indigo-600",
  "bg-teal-600",
  "bg-orange-600",
  "bg-rose-600",
  "bg-sky-600",
  "bg-violet-600",
];
const dateLabel = (date: string | null, language: string) =>
  date
    ? new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
        new Date(date),
      )
    : "";
const durationLabel = (duration: number | null) =>
  duration == null
    ? ""
    : `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, "0")}`;

function useIntersection(load: () => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) load();
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [load, enabled]);
  return ref;
}

function ChatAvatar({
  chat,
  size = "size-11",
}: {
  chat: TelegramChat;
  size?: string;
}) {
  const color =
    colors[
      Math.abs(
        [...chat.id].reduce((acc, char) => acc + char.charCodeAt(0), 0),
      ) % colors.length
    ];
  const initials = chat.title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className={`${size} ${chat.isForum ? "rounded-[30%]" : "rounded-full"} ${color} sv-on-dark-media relative grid shrink-0 place-items-center overflow-hidden text-sm font-semibold text-white`}
    >
      {initials}
      {chat.avatarUrl && (
        <img
          src={chat.avatarUrl}
          alt=""
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
        />
      )}
    </span>
  );
}

function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation("telegramBrowser");
  const status = error instanceof AxiosError ? error.response?.status : null;
  const message =
    status === 404
      ? t("notMember")
      : status === 429
        ? t("rateLimited")
        : status === 403
          ? t("permission")
          : t("error");
  return (
    <div
      role="alert"
      className="grid place-items-center gap-3 p-8 text-center text-muted-foreground"
    >
      <p>{message}</p>
      <Button variant="outline" onClick={retry}>
        {t("retry")}
      </Button>
    </div>
  );
}

function TopicList({
  topics,
  topicId,
  loading,
  error,
  retry,
  onSelect,
}: {
  topics: TelegramTopic[] | undefined;
  topicId: number | null;
  loading: boolean;
  error: unknown;
  retry: () => void;
  onSelect: (id: number) => void;
}) {
  const { t, i18n } = useTranslation("telegramBrowser");
  const ordered = [...(topics ?? [])].sort((a, b) =>
    a.id === 1 ? -1 : b.id === 1 ? 1 : 0,
  );
  return (
    <div className="sv-telegram-scroll min-h-0 flex-1 overflow-y-auto p-2">
      {error ? (
        <ErrorState error={error} retry={retry} />
      ) : loading ? (
        Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="mb-2 h-12 w-full rounded-lg" />
        ))
      ) : (
        ordered.map((topic) => (
          <button
            key={topic.id}
            type="button"
            aria-current={topicId === topic.id ? "true" : undefined}
            onClick={() => onSelect(topic.id)}
            className={`mb-1 flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary ${topicId === topic.id ? "bg-primary/10 text-primary" : "hover:bg-muted"}`}
          >
            <Hash
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
              style={
                topic.iconColor
                  ? {
                      color: `#${topic.iconColor.toString(16).padStart(6, "0")}`,
                    }
                  : undefined
              }
            />
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium leading-[1.6]">
                {topic.id === 1 ? t("general") : topic.title}
              </span>
              {topic.lastMessageDate && (
                <span className="block text-[10px] text-muted-foreground">
                  {dateLabel(topic.lastMessageDate, i18n.language)}
                </span>
              )}
            </span>
          </button>
        ))
      )}
    </div>
  );
}

function CopyJobNotice({
  id,
  onFinish,
}: {
  id: string;
  onFinish: (failed: boolean) => void;
}) {
  const { t } = useTranslation("telegramBrowser");
  const job = useTelegramJob(id);
  const finished = useRef(false);
  useEffect(() => {
    if (finished.current) return;
    const value = job.data;
    if (!value) return;
    if (value.status === "completed" || value.status === "failed") {
      finished.current = true;
      if (value.status === "completed") toast.success(t("copyDone"), { id });
      else toast.error(t("copyFailed"), { id });
      onFinish(value.status === "failed");
    } else
      toast.loading(
        t("copyProgress", {
          processed: value.progress?.processed ?? 0,
          total: value.progress?.total ?? 0,
        }),
        { id },
      );
  }, [job.data, id, onFinish, t]);
  return null;
}

function Viewer({
  item,
  album,
  onClose,
}: {
  item: TelegramMediaItem;
  album: TelegramMediaItem[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("telegramBrowser");
  const { t: playerT } = useTranslation("player");
  const [index, setIndex] = useState(
    Math.max(
      0,
      album.findIndex((entry) => entry.messageId === item.messageId),
    ),
  );
  const playback = useTelegramPlayback();
  const current = album[index] ?? item;
  const playbackType =
    playback.data?.mime === "video/webm"
      ? "video/webm"
      : playback.data?.mime === "video/ogg"
        ? "video/ogg"
        : "video/mp4";
  useEffect(() => {
    if (current.kind !== "photo")
      playback.mutate({ chatId: current.chatId, messageId: current.messageId });
  }, [current.chatId, current.messageId, current.kind]);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft")
        setIndex((value) => Math.max(0, value - 1));
      if (event.key === "ArrowRight")
        setIndex((value) => Math.min(album.length - 1, value + 1));
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [album.length]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        style={{
          width: "min(96vw, 72rem)",
          maxWidth: "none",
          maxHeight: "94vh",
        }}
        className="overflow-hidden bg-background p-3"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle className="truncate pr-10">
            {current.caption || t(current.kind)}
          </DialogTitle>
        </DialogHeader>
        <div
          className="relative flex min-h-64 items-center justify-center overflow-hidden rounded-xl bg-black"
          style={{ height: "min(72vh, 800px)" }}
        >
          {current.kind === "photo" ? (
            <img
              src={current.previewUrl}
              alt={current.caption || t("photo")}
              className="max-h-full max-w-full object-contain"
            />
          ) : playback.isPending ? (
            <LoaderCircle className="sv-on-dark-media size-8 animate-spin text-white" />
          ) : playback.data ? (
            <MediaPlayer
              key={current.messageId}
              title={current.caption || t("video")}
              src={{ src: playback.data.url, type: playbackType }}
              className="h-full w-full"
            >
              <MediaProvider />
              <DefaultVideoLayout
                icons={defaultLayoutIcons}
                translations={
                  playerT("vidstack", {
                    returnObjects: true,
                  }) as DefaultLayoutTranslations
                }
              />
            </MediaPlayer>
          ) : (
            <p className="sv-on-dark-media text-white">{t("viewerError")}</p>
          )}
          {album.length > 1 && (
            <>
              <Button
                variant="secondary"
                size="icon"
                className="absolute left-2 top-1/2 -translate-y-1/2"
                aria-label={t("previous")}
                disabled={index === 0}
                onClick={() => setIndex((value) => value - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                className="absolute right-2 top-1/2 -translate-y-1/2"
                aria-label={t("next")}
                disabled={index === album.length - 1}
                onClick={() => setIndex((value) => value + 1)}
              >
                <ChevronRight />
              </Button>
            </>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {dateLabel(current.date, i18n.language)}
          {album.length > 1 ? ` · ${index + 1}/${album.length}` : ""}
        </p>
      </DialogContent>
    </Dialog>
  );
}

export function TelegramBrowser({
  onClose,
  standalone = false,
  onAdded,
  rememberLastChat = false,
  onCreateAlbum,
  showCloseButton = true,
  mediaType,
  singleSelect = false,
  selectLabel,
}: {
  onClose?: () => void;
  standalone?: boolean;
  onAdded?: (fileIds: string[]) => void;
  rememberLastChat?: boolean;
  onCreateAlbum?: (fileIds: string[], title: string) => void;
  showCloseButton?: boolean;
  mediaType?: "photo" | "video";
  singleSelect?: boolean;
  selectLabel?: string;
}) {
  const { t, i18n } = useTranslation("telegramBrowser");
  const navigate = useNavigate();
  const [folderId, setFolderId] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [chat, setChat] = useState<TelegramChat | null>(() => {
    if (!rememberLastChat) return null;
    try {
      const saved = JSON.parse(
        localStorage.getItem("albums.lastBrowserChat") ?? "null",
      ) as TelegramChat | null;
      return saved &&
        typeof saved.id === "string" &&
        typeof saved.title === "string"
        ? saved
        : null;
    } catch {
      return null;
    }
  });
  const [topicId, setTopicId] = useState<number | null>(null);
  const [topicSheetOpen, setTopicSheetOpen] = useState(false);
  const [type, setType] = useState<"all" | "photo" | "video">(mediaType ?? "all");
  const [selecting, setSelecting] = useState(singleSelect);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [lastIndex, setLastIndex] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{
    item: TelegramMediaItem;
    album: TelegramMediaItem[];
  } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [destination, setDestination] = useState("root");
  const [mode, setMode] = useState<"reference" | "copy">("reference");
  const [jobIds, setJobIds] = useState<Array<{ id: string; itemKey: string }>>(
    [],
  );
  const folders = useTelegramFolders();
  const chats = useTelegramChats(folderId, search);
  const topics = useTelegramTopics(chat?.id ?? null, Boolean(chat?.isForum));
  const media = useTelegramMedia(chat?.id ?? null, topicId, type);
  const libraryFolders = useFolders();
  const add = useTelegramAdd();
  const links = useTelegramLinks();
  const createMedia = useTelegramCreateMedia();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  const chatItems = chats.data?.pages.flatMap((page) => page.items) ?? [];
  const rawEntries = media.data?.pages.flatMap((page) => page.items) ?? [];
  const entries = mediaType
    ? rawEntries.flatMap<TelegramEntry>((entry) => {
        if (entry.type === "divider") return [];
        if (entry.type === "album") {
          const items = entry.items.filter((item) => item.kind === mediaType);
          return items.length ? [{ ...entry, items }] : [];
        }
        return entry.kind === mediaType ? [entry] : [];
      })
    : rawEntries;
  const allItems = useMemo(
    () => entries.flatMap(entryItems).filter((item) => !item.alreadyInLibrary),
    [entries],
  );
  const selectedItems = allItems.filter((item) => selected.has(keyOf(item)));
  const chatSentinel = useIntersection(
    () => {
      if (chats.hasNextPage && !chats.isFetchingNextPage)
        void chats.fetchNextPage();
    },
    Boolean(chats.hasNextPage && !chats.isFetchingNextPage),
  );
  const mediaSentinel = useIntersection(
    () => {
      if (media.hasNextPage && !media.isFetchingNextPage)
        void media.fetchNextPage();
    },
    Boolean(chat && media.hasNextPage && !media.isFetchingNextPage),
  );
  const chooseChat = (value: TelegramChat) => {
    setChat(value);
    if (rememberLastChat)
      localStorage.setItem("albums.lastBrowserChat", JSON.stringify(value));
    setTopicId(value.isForum ? 1 : null);
    setTopicSheetOpen(false);
    setType(mediaType ?? "all");
    setSelected(new Set());
    setLastIndex(null);
  };
  const chooseTopic = (id: number) => {
    setTopicId(id);
    setSelected(new Set());
    setLastIndex(null);
    setTopicSheetOpen(false);
  };
  const toggle = (item: TelegramMediaItem, shift: boolean) => {
    if (item.alreadyInLibrary) return;
    const index = allItems.findIndex(
      (candidate) => keyOf(candidate) === keyOf(item),
    );
    if (index < 0) return;
    setSelected((before) => {
      const next = new Set(before);
      if (singleSelect) return next.has(keyOf(item)) ? new Set() : new Set([keyOf(item)]);
      if (shift && lastIndex !== null) {
        for (const candidate of allItems.slice(
          Math.min(index, lastIndex),
          Math.max(index, lastIndex) + 1,
        ))
          next.add(keyOf(candidate));
      } else if (next.has(keyOf(item))) next.delete(keyOf(item));
      else next.add(keyOf(item));
      return next;
    });
    setLastIndex(index);
  };
  const addSelected = async () => {
    const refs = selectedItems.slice(0, singleSelect ? 1 : undefined).map(({ chatId, messageId }) => ({
      chatId,
      messageId,
    }));
    const toastId = toast.loading(t("adding"));
    try {
      const result = await add.mutateAsync({
        items: refs,
        mode,
        folderId: destination === "root" ? null : destination,
      });
      onAdded?.(
        result.results.flatMap((item) => (item.fileId ? [item.fileId] : [])),
      );
      const count = (status: string) =>
        result.results.filter((item) => item.status === status).length;
      toast.success(
        t("addSummary", {
          added: count("added"),
          queued: count("queued"),
          skipped: count("skipped"),
          failed: count("error"),
        }),
        {
          id: toastId,
          description: result.results
            .map(
              (item) =>
                `#${item.messageId}: ${t(item.status === "added" ? "resultAdded" : item.status === "queued" ? "resultQueued" : item.status === "skipped" ? "resultSkipped" : "resultFailed")}`,
            )
            .join(" · "),
        },
      );
      setSelected(
        new Set(
          result.results.filter((item) => item.status === "error").map(keyOf),
        ),
      );
      setJobIds((before) => [
        ...before,
        ...result.results.flatMap((item) =>
          item.jobId ? [{ id: item.jobId, itemKey: keyOf(item) }] : [],
        ),
      ]);
      setAddOpen(false);
    } catch {
      toast.error(t("error"), { id: toastId });
    }
  };
  const copyLinks = async () => {
    try {
      const result = await links.mutateAsync(
        selectedItems.map(({ chatId, messageId }) => ({ chatId, messageId })),
      );
      await navigator.clipboard.writeText(result.text);
      toast.success(t("linksCopied"));
    } catch {
      toast.error(t("clipboardError"));
    }
  };
  const draft = async () => {
    try {
      const result = await createMedia.mutateAsync(
        selectedItems.map(({ chatId, messageId }) => ({ chatId, messageId })),
      );
      onClose?.();
      navigate(result.url);
    } catch {
      toast.error(t("draftError"));
    }
  };
  return (
    <section
      className={`flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground ${standalone ? "h-[calc(100dvh-9rem)] min-h-[34rem]" : "h-[calc(90dvh-2rem)]"}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{t("title")}</h1>
          <p className="hidden text-sm text-muted-foreground sm:block">
            {t("description")}
          </p>
        </div>
        <div className="flex gap-2">
          {!standalone && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onClose?.();
                navigate("/admin/library/telegram");
              }}
            >
              <ExternalLink className="size-4" />{" "}
              <span className="hidden sm:inline">{t("openPage")}</span>
            </Button>
          )}
          {!standalone && onClose && showCloseButton && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label={t("close")}
              title={t("close")}
              onClick={onClose}
            >
              <X className="size-4" />
            </Button>
          )}
          {standalone && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/admin/library")}
            >
              {t("back")}
            </Button>
          )}
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside
          className={`${chat ? "hidden md:flex" : "flex"} min-h-0 w-full border-r md:w-80 md:shrink-0`}
        >
          <div className="flex w-20 shrink-0 flex-col border-r bg-muted/30 p-1.5">
            <div
              role="tablist"
              aria-label={t("allChats")}
              aria-orientation="vertical"
              className="sv-telegram-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto"
            >
              {(
                folders.data ?? [
                  { id: "all", emoji: null, title: t("allChats") },
                  { id: "archived", emoji: null, title: t("archived") },
                ]
              ).map((folder, index, list) => (
                <button
                  key={folder.id}
                  type="button"
                  role="tab"
                  aria-selected={folderId === folder.id}
                  tabIndex={folderId === folder.id ? 0 : -1}
                  onKeyDown={(event) => {
                    const next =
                      event.key === "ArrowDown"
                        ? index + 1
                        : event.key === "ArrowUp"
                          ? index - 1
                          : event.key === "Home"
                            ? 0
                            : event.key === "End"
                              ? list.length - 1
                              : null;
                    if (next === null) return;
                    event.preventDefault();
                    const sibling = list[(next + list.length) % list.length];
                    if (!sibling) return;
                    setFolderId(sibling.id);
                    setChat(null);
                    (
                      event.currentTarget.parentElement?.children[
                        (next + list.length) % list.length
                      ] as HTMLElement | undefined
                    )?.focus();
                  }}
                  onClick={() => {
                    setFolderId(folder.id);
                    setChat(null);
                  }}
                  title={
                    folder.id === "all"
                      ? t("allChats")
                      : folder.id === "archived"
                        ? t("archived")
                        : folder.title
                  }
                  className={`flex min-h-16 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary ${folderId === folder.id ? "bg-primary/12 font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                >
                  {folder.id === "all" ? (
                    <MessagesSquare
                      className="size-5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : folder.id === "archived" ? (
                    <Archive className="size-5 shrink-0" aria-hidden="true" />
                  ) : folder.emoji ? (
                    <span className="text-xl leading-none" aria-hidden="true">
                      {folder.emoji}
                    </span>
                  ) : (
                    <Folder className="size-5 shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className="w-full truncate"
                    style={{ fontSize: "8px", lineHeight: 1.6 }}
                  >
                    {folder.id === "all"
                      ? t("allChats")
                      : folder.id === "archived"
                        ? t("archived")
                        : folder.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="relative shrink-0 border-b p-2">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className="pl-9"
                placeholder={t("searchChats")}
                aria-label={t("searchChats")}
              />
            </div>
            <div className="sv-telegram-scroll min-h-0 flex-1 overflow-y-auto p-2">
              {folders.isError ? (
                <ErrorState
                  error={folders.error}
                  retry={() => void folders.refetch()}
                />
              ) : chats.isError ? (
                <ErrorState
                  error={chats.error}
                  retry={() => void chats.refetch()}
                />
              ) : (
                <>
                  {chatItems.map((value) => (
                    <button
                      key={value.id}
                      type="button"
                      onClick={() => chooseChat(value)}
                      className={`flex w-full items-center gap-3 rounded-xl p-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary ${chat?.id === value.id ? "bg-primary/10" : ""}`}
                    >
                      <ChatAvatar chat={value} size="size-9" />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[13px] font-medium leading-[1.6] wrap-break-word">
                          {value.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t(
                            value.isForum
                              ? "forum"
                              : value.type === "channel"
                                ? "channel"
                                : "group",
                          )}{" "}
                          ·{" "}
                          {dateLabel(value.lastMessageDate, i18n.language) ||
                            t("unknownDate")}
                        </span>
                      </span>
                    </button>
                  ))}
                  {(chats.isPending || chats.isFetchingNextPage) &&
                    Array.from({ length: 5 }, (_, index) => (
                      <div key={index} className="flex gap-2 p-2">
                        <Skeleton className="size-9 rounded-full" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-3/4" />
                          <Skeleton className="h-3 w-1/2" />
                        </div>
                      </div>
                    ))}
                  {!chats.isPending && chatItems.length === 0 && (
                    <p className="p-6 text-center text-sm text-muted-foreground">
                      {t("noChats")}
                    </p>
                  )}
                  {!chats.hasNextPage && chatItems.length > 0 && (
                    <p className="p-4 text-center text-xs text-muted-foreground">
                      {t("endChats")}
                    </p>
                  )}
                  <div ref={chatSentinel} />
                </>
              )}
            </div>
          </div>
        </aside>
        {chat?.isForum && (
          <aside
            aria-label={t("topics")}
            className="hidden min-h-0 w-40 shrink-0 flex-col border-r bg-muted/10 lg:flex xl:w-44"
          >
            <div className="border-b px-3 py-3 text-xs font-semibold text-muted-foreground">
              {t("topics")}
            </div>
            <TopicList
              topics={topics.data}
              topicId={topicId}
              loading={topics.isPending}
              error={topics.error}
              retry={() => void topics.refetch()}
              onSelect={chooseTopic}
            />
          </aside>
        )}
        <main
          className={`${chat ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col`}
        >
          {!chat ? (
            <div className="grid flex-1 place-items-center text-muted-foreground">
              {t("chooseChat")}
            </div>
          ) : (
            <>
              <div className="shrink-0 border-b p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label={t("back")}
                    onClick={() => setChat(null)}
                  >
                    <ArrowLeft />
                  </Button>
                  <ChatAvatar chat={chat} size="size-9" />
                  <div className="min-w-0 flex-1">
                    <h2 className="line-clamp-2 text-sm font-semibold leading-[1.6] wrap-break-word">
                      {chat.title}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        chat.isForum
                          ? "forum"
                          : chat.type === "channel"
                            ? "channel"
                            : "group",
                      )}
                    </p>
                  </div>
                  {!singleSelect && <Button
                    variant={selecting ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setSelecting(!selecting);
                      setSelected(new Set());
                    }}
                  >
                    {t(selecting ? "doneSelecting" : "select")}
                  </Button>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="flex gap-1 rounded-lg bg-muted p-1">
                    {(mediaType ? [mediaType] : ["all", "photo", "video"] as const).map((value) => (
                      <button
                        type="button"
                        key={value}
                        onClick={() => {
                          setType(value);
                          setSelected(new Set());
                        }}
                        className={`rounded-md px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary ${type === value ? "bg-background shadow-sm" : ""}`}
                      >
                        {t(
                          value === "all"
                            ? "all"
                            : value === "photo"
                              ? "photos"
                              : "videos",
                        )}
                      </button>
                    ))}
                  </div>
                  {chat.isForum && (
                    <Sheet
                      open={topicSheetOpen}
                      onOpenChange={setTopicSheetOpen}
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        className="lg:hidden"
                        onClick={() => setTopicSheetOpen(true)}
                      >
                        <ListTree className="size-4" />
                        {t("topics")}
                      </Button>
                      <SheetContent
                        side="left"
                        aria-describedby={undefined}
                        className="w-72 gap-0"
                      >
                        <SheetHeader>
                          <SheetTitle>{t("topics")}</SheetTitle>
                        </SheetHeader>
                        <TopicList
                          topics={topics.data}
                          topicId={topicId}
                          loading={topics.isPending}
                          error={topics.error}
                          retry={() => void topics.refetch()}
                          onSelect={chooseTopic}
                        />
                      </SheetContent>
                    </Sheet>
                  )}
                </div>
              </div>
              <div className="sv-telegram-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
                {media.isError ? (
                  <ErrorState
                    error={media.error}
                    retry={() => void media.refetch()}
                  />
                ) : (
                  <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {splitMediaRows(entries).map((row) =>
                      row.type === "divider" ? (
                        <div
                          key={`d-${row.entry.messageId}`}
                          className="col-span-full flex items-center gap-3 text-sm text-muted-foreground"
                        >
                          <span className="h-px flex-1 bg-border" />
                          <span className="text-xl">{row.entry.emoji}</span>
                          <time className="text-xs">
                            {dateLabel(row.entry.date, i18n.language)}
                          </time>
                          <span className="h-px flex-1 bg-border" />
                        </div>
                      ) : (
                        <div
                          key={`row-${row.entries[0]?.type === "album" ? row.entries[0].groupedId : row.entries[0]?.messageId}`}
                          className="col-span-full grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
                        >
                        {row.entries.map((entry) => (
                        <div
                          key={
                            entry.type === "album"
                              ? `a-${entry.groupedId}`
                              : `m-${entry.messageId}`
                          }
                          className="flex h-full flex-col rounded-xl border bg-background p-2 shadow-sm"
                        >
                          <div className="relative">
                            {selecting && !singleSelect && entry.type === "album" && (
                              <Button
                                size="sm"
                                variant="secondary"
                                className="mb-2"
                                onClick={() =>
                                  setSelected((before) => {
                                    const next = new Set(before);
                                    const available = entry.items.filter(
                                      (item) => !item.alreadyInLibrary,
                                    );
                                    const all = available.every((item) =>
                                      next.has(keyOf(item)),
                                    );
                                    available.forEach((item) =>
                                      all
                                        ? next.delete(keyOf(item))
                                        : next.add(keyOf(item)),
                                    );
                                    return next;
                                  })
                                }
                              >
                                <Check className="size-4" />
                                {t("selectAllAlbum")}
                              </Button>
                            )}
                            {onCreateAlbum && entry.type === "album" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="mb-2"
                                onClick={() => {
                                  void add
                                    .mutateAsync({
                                      items: entry.items.map(
                                        ({ chatId, messageId }) => ({
                                          chatId,
                                          messageId,
                                        }),
                                      ),
                                      mode: "reference",
                                      folderId: null,
                                    })
                                    .then((result) => {
                                      const ids = result.results.flatMap(
                                        (row) =>
                                          row.fileId ? [row.fileId] : [],
                                      );
                                      if (ids.length)
                                        onCreateAlbum(
                                          ids,
                                          entry.items[0]?.caption.split(
                                            "\n",
                                          )[0] ?? "",
                                        );
                                    })
                                    .catch(() => toast.error(t("error")));
                                }}
                              >
                                {t("createAlbum")}
                              </Button>
                            )}
                            <AlbumCollageGrid
                              items={entryItems(entry)}
                              showAll={selecting}
                              aspectRatio={selecting ? undefined : 16 / 10}
                              getKey={(item) => String(item.messageId)}
                              renderTile={(item, index, hiddenCount) => (
                                <button
                                  key={item.messageId}
                                  type="button"
                                  aria-label={`${t("openViewer")}: ${t(item.kind)}`}
                                  aria-pressed={
                                    selecting
                                      ? selected.has(keyOf(item))
                                      : undefined
                                  }
                                  onClick={(event) =>
                                    selecting
                                      ? toggle(item, event.shiftKey)
                                      : setViewer({ item, album: entryItems(entry) })
                                  }
                                  disabled={selecting && item.alreadyInLibrary}
                                  className="group relative block size-full min-h-0 overflow-hidden bg-muted text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                                >
                                  <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-muted" />
                                  <img
                                    src={item.thumbnailUrl}
                                    alt=""
                                    aria-hidden="true"
                                    loading="lazy"
                                    decoding="async"
                                    className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-xl"
                                  />
                                  <img
                                    src={item.previewUrl}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    onError={(event) => {
                                      event.currentTarget.style.display =
                                        "none";
                                    }}
                                    className="absolute inset-0 size-full object-contain"
                                  />
                                  <span className="sv-on-dark-media absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/75 to-transparent p-2 text-xs text-white">
                                    <span className="rounded bg-black/50 px-1.5 py-0.5">
                                      {t(item.kind)}
                                    </span>
                                    {item.duration != null && (
                                      <span className="rounded bg-black/50 px-1.5 py-0.5">
                                        {durationLabel(item.duration)}
                                      </span>
                                    )}
                                  </span>
                                  {item.kind !== "photo" && (
                                    <Play className="sv-on-dark-media absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 fill-white text-white drop-shadow" />
                                  )}
                                  {index === 4 && hiddenCount > 0 && (
                                    <span className="sv-on-dark-media absolute inset-0 grid place-items-center bg-black/55 text-2xl font-bold text-white">
                                      +{hiddenCount}
                                    </span>
                                  )}
                                  {item.alreadyInLibrary && (
                                    <Badge className="absolute right-2 top-2">
                                      {t("inLibrary")}
                                    </Badge>
                                  )}
                                  {selecting && !item.alreadyInLibrary && (
                                    <span
                                      className={`absolute left-2 top-2 grid size-6 place-items-center rounded-md border-2 ${selected.has(keyOf(item)) ? "border-primary bg-primary text-primary-foreground" : "sv-on-dark-media border-white bg-black/50 text-white"}`}
                                    >
                                      {selected.has(keyOf(item)) && (
                                        <Check className="size-4" />
                                      )}
                                    </span>
                                  )}
                                </button>
                              )}
                            />
                          </div>
                          <p className="mt-2 line-clamp-2 min-h-[3.2em] whitespace-pre-wrap px-1 text-sm leading-[1.6]">
                            {entryItems(entry)[0]?.caption || "\u00a0"}
                          </p>
                          <time className="mt-auto block px-1 pt-2 text-xs text-muted-foreground">
                            {dateLabel(
                              entryItems(entry)[0]?.date ?? null,
                              i18n.language,
                            )}
                          </time>
                        </div>
                        ))}
                        </div>
                      ),
                    )}
                    {(media.isPending || media.isFetchingNextPage) &&
                      Array.from({ length: 6 }, (_, index) => (
                        <Skeleton
                          key={index}
                          className="h-48 w-full rounded-xl"
                        />
                      ))}
                    {!media.isPending && entries.length === 0 && (
                      <p className="col-span-full p-12 text-center text-sm text-muted-foreground">
                        {t("noMedia")}
                      </p>
                    )}
                    {!media.hasNextPage && entries.length > 0 && (
                      <p className="col-span-full p-4 text-center text-xs text-muted-foreground">
                        {t("endMedia")}
                      </p>
                    )}
                    <div ref={mediaSentinel} className="col-span-full h-px" />
                  </div>
                )}
              </div>
              {selecting && selectedItems.length > 0 && (
                <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background/95 p-3 shadow-lg backdrop-blur">
                  <strong className="mr-auto text-sm">
                    {t("selectedCount", { count: selectedItems.length })}
                  </strong>
                  {!singleSelect && <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void copyLinks()}
                    disabled={links.isPending}
                  >
                    <Copy className="size-4" />
                    {t("copyLinks")}
                  </Button>}
                  {!singleSelect && <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void draft()}
                    disabled={createMedia.isPending}
                  >
                    <Film className="size-4" />
                    {t("createMovie")}
                  </Button>}
                  <Button size="sm" disabled={add.isPending} onClick={() => singleSelect ? void addSelected() : setAddOpen(true)}>
                    {selectLabel ?? t("addToLibrary")}
                  </Button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      {viewer && (
        <Viewer
          item={viewer.item}
          album={viewer.album}
          onClose={() => setViewer(null)}
        />
      )}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("addToLibrary")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block space-y-2 text-sm">
              <span>{t("destination")}</span>
              <Select
                value={destination}
                onValueChange={(value) => setDestination(value ?? "root")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="root">{t("rootFolder")}</SelectItem>
                  {libraryFolders.data?.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <fieldset className="space-y-2">
              <legend className="text-sm">{t("mode")}</legend>
              {(["reference", "copy"] as const).map((value) => (
                <label
                  key={value}
                  className="flex cursor-pointer gap-3 rounded-lg border p-3 text-sm"
                >
                  <input
                    type="radio"
                    name="telegram-add-mode"
                    checked={mode === value}
                    onChange={() => setMode(value)}
                    className="accent-primary"
                  />
                  <span>
                    <strong className="block">{t(value)}</strong>
                    <span className="text-muted-foreground">
                      {t(value === "reference" ? "referenceHelp" : "copyHelp")}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                {t("cancel")}
              </Button>
              <Button
                onClick={() => void addSelected()}
                disabled={add.isPending}
              >
                {t("confirmAdd")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {jobIds.map((job) => (
        <CopyJobNotice
          key={job.id}
          id={job.id}
          onFinish={(failed) => {
            if (failed)
              setSelected((before) => new Set(before).add(job.itemKey));
            setJobIds((before) =>
              before.filter((value) => value.id !== job.id),
            );
          }}
        />
      ))}
    </section>
  );
}
