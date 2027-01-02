import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import {
  GripVertical,
  ImagePlus,
  Plus,
  Upload,
  Send,
  Library,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Progress } from "../../components/ui/progress";
import { Switch } from "../../components/ui/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs";
import { Textarea } from "../../components/ui/textarea";
import { FilePicker } from "../admin/FilePicker";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { filesApi } from "../files/api/filesApi";
import { TelegramBrowser } from "../telegram-browser/TelegramBrowser";
import {
  useTelegramChats,
  useTelegramTopics,
} from "../telegram-browser/api/hooks";
import type { TelegramChat } from "../telegram-browser/api/telegramBrowserApi";
import {
  albumsApi,
  type AlbumInput,
  type AlbumItem,
  type LocalText,
} from "./albumsApi";
import { useAdminAlbum, useAdminCategories, useAdminModels, useTelegramSyncJob } from "./hooks";
import { useAlbumUpload, type UploadDestination } from "./useAlbumUpload";
import { apiBaseUrl } from "../../lib/apiBaseUrl";

const apiBase = apiBaseUrl;
const blank = (): AlbumInput => ({
  slug: "",
  modelId: "",
  title: { en: "", km: "" },
  description: { en: "", km: "" },
  albumDate: null,
  rating: "general",
  status: "draft",
  publishAt: null,
  categoryIds: [],
  rightsConfirmed: false,
  telegramSyncEnabled: false,
});
function imageFor(item: AlbumItem) {
  const id = item.variant320FileId ?? item.thumbnailFileId ?? item.fileId;
  return `${apiBase}/files/${id}/image`;
}

function SortableTile({
  item,
  index,
  selected,
  onSelect,
  onCaption,
  onCover,
  onRemove,
}: {
  item: AlbumItem;
  index: number;
  selected: boolean;
  onSelect: (shift: boolean) => void;
  onCaption: () => void;
  onCover: () => void;
  onRemove: () => Promise<void>;
}) {
  const { t } = useTranslation("albums");
  const sortable = useSortable({ id: item.id });
  return (
    <div
      ref={sortable.setNodeRef}
      style={{
        transform: sortable.transform
          ? `translate3d(${sortable.transform.x}px, ${sortable.transform.y}px, 0)`
          : undefined,
        transition: sortable.transition,
      }}
      className="group relative min-w-0 overflow-hidden rounded-xl border bg-card"
    >
      <div className="relative aspect-square bg-muted">
        <img
          src={imageFor(item)}
          className="size-full object-cover"
          alt={item.caption.en || item.caption.km || ""}
          loading="lazy"
        />
        <span className="absolute left-2 top-2 rounded-md bg-background/85 px-2 py-1 text-xs font-semibold">
          {index + 1}
        </span>
        <Badge className="absolute right-2 top-2">
          {t(item.kind === "video" ? "video" : "photo")}
        </Badge>
        <button
          className="absolute bottom-2 left-2 rounded-lg bg-background/85 p-2"
          aria-label={t("selectedCount", { count: selected ? 1 : 0 })}
          onClick={(event) => onSelect(event.shiftKey)}
        >
          <Checkbox checked={selected} />
        </button>
        <button
          className="absolute bottom-2 right-2 rounded-lg bg-background/85 p-2 touch-none"
          ref={sortable.setActivatorNodeRef}
          {...sortable.attributes}
          {...sortable.listeners}
          aria-label={t("reorderHint")}
        >
          <GripVertical className="size-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1 p-2">
        <Button size="sm" variant="ghost" onClick={onCaption}>
          {t("caption")}
        </Button>
        {item.kind === "image" && (
          <Button size="sm" variant="ghost" onClick={onCover}>
            {t("setCover")}
          </Button>
        )}
        <ConfirmDialog trigger={<Button size="sm" variant="ghost">{t("remove")}</Button>}
          title={t("remove")} description={t("confirmRemoveItem")}
          destructive onConfirm={onRemove} />
      </div>
    </div>
  );
}

function DestinationPicker({
  value,
  onChange,
}: {
  value: UploadDestination;
  onChange: (next: UploadDestination) => void;
}) {
  const { t } = useTranslation("albums");
  const [search, setSearch] = useState("");
  const chats = useTelegramChats("all", search);
  const options = chats.data?.pages.flatMap((page) => page.items) ?? [];
  const selectedChat = options.find((chat) => chat.id === value.chatId) ?? null;
  const topics = useTelegramTopics(value.chatId, !!selectedChat?.isForum);
  const choose = (chat: TelegramChat | null) => {
    onChange({ ...value, chatId: chat?.id ?? null, topicId: null });
    if (chat) localStorage.setItem("albums.lastChat", chat.id);
  };
  return (
    <div className="space-y-3">
      <Label>{t("destination")}</Label>
      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("search")}
        aria-label={t("search")}
      />
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border p-2">
        <button
          type="button"
          className={`flex w-full items-center gap-2 rounded-lg p-2 text-left ${!value.chatId ? "bg-primary/15 text-primary" : "hover:bg-muted"}`}
          onClick={() => choose(null)}
        >
          <Library className="size-5" />
          {t("defaultStorage")}
        </button>
        {options.map((chat) => (
          <button
            type="button"
            key={chat.id}
            className={`flex w-full items-center gap-2 rounded-lg p-2 text-left ${value.chatId === chat.id ? "bg-primary/15 text-primary" : "hover:bg-muted"}`}
            onClick={() => choose(chat)}
          >
            <span
              className={`grid size-9 shrink-0 place-items-center overflow-hidden bg-primary/15 ${chat.isForum ? "rounded-[30%]" : "rounded-full"}`}
            >
              {chat.avatarUrl ? (
                <img
                  src={chat.avatarUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                chat.title.slice(0, 2)
              )}
            </span>
            <span className="min-w-0 truncate text-sm">{chat.title}</span>
          </button>
        ))}
        {chats.hasNextPage && (
          <Button variant="ghost" onClick={() => void chats.fetchNextPage()}>
            {t("showMore")}
          </Button>
        )}
      </div>
      {selectedChat?.isForum && (
        <select
          className="sv-native-select h-10 w-full rounded-xl border border-input bg-background"
          value={value.topicId ?? ""}
          onChange={(event) =>
            onChange({ ...value, topicId: Number(event.target.value) || null })
          }
          aria-label={t("topic")}
        >
          <option value="">{t("all")}</option>
          {topics.data?.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.title}
            </option>
          ))}
        </select>
      )}
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="album-original">{t("keepOriginal")}</Label>
        <Switch
          id="album-original"
          checked={value.keepOriginal}
          onCheckedChange={(checked) =>
            onChange({ ...value, keepOriginal: checked })
          }
        />
      </div>
    </div>
  );
}

export function AdminAlbumEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation("albums");
  const syncSettings = useSiteSettings().telegramSync;
  const client = useQueryClient();
  const album = useAdminAlbum(id === "new" ? undefined : id);
  const models = useAdminModels();
  const categories = useAdminCategories();
  const [form, setForm] = useState<AlbumInput>(blank);
  const [open, setOpen] = useState<"upload" | "telegram" | "library" | null>(
    null,
  );
  const [destination, setDestination] = useState<UploadDestination>(() => ({
    chatId: localStorage.getItem("albums.lastChat"),
    topicId: null,
    keepOriginal: true,
  }));
  const [overrideDestination, setOverrideDestination] = useState(false);
  useEffect(() => { if (open === "upload") setOverrideDestination(false); }, [open]);
  const [pullJobId, setPullJobId] = useState<string | null>(null);
  const pullJob = useTelegramSyncJob(pullJobId);
  useEffect(() => {
    if (pullJob.data?.status === "completed") {
      toast.success(t("pullSummary", { added: pullJob.data.result?.added ?? 0, skipped: pullJob.data.result?.skipped ?? 0, failed: pullJob.data.result?.failed ?? 0 }));
      setPullJobId(null);
      void client.invalidateQueries({ queryKey: ["admin-album", id] });
    } else if (pullJob.data?.status === "failed") {
      toast.error(pullJob.data.error ?? t("syncError"));
      setPullJobId(null);
    }
  }, [pullJob.data, client, id, t]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [lastIndex, setLastIndex] = useState<number | null>(null);
  const [captionItem, setCaptionItem] = useState<AlbumItem | null>(null);
  const [caption, setCaption] = useState<LocalText>({ en: "", km: "" });
  const [libraryFile, setLibraryFile] = useState<string | null>(null);
  const [ordered, setOrdered] = useState<AlbumItem[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const upload = useAlbumUpload(id ?? "");
  useEffect(() => {
    if (album.data) {
      const value = album.data;
      setForm({
        slug: value.slug,
        modelId: value.modelId,
        title: value.title,
        description: value.description,
        albumDate: value.albumDate,
        rating: value.rating,
        status: value.status,
        publishAt: value.publishAt,
        categoryIds: value.categoryIds ?? [],
        rightsConfirmed: value.rightsConfirmed ?? false,
        telegramSyncEnabled: value.telegramSyncEnabled ?? false,
      });
      setOrdered(value.items ?? []);
    }
  }, [album.data]);
  const save = useMutation({
    mutationFn: () => albumsApi.saveAlbum(form, id === "new" ? undefined : id),
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: ["admin-albums"] });
      if (id === "new")
        navigate(`/admin/albums/${saved.id}/edit`, { replace: true });
      else void client.invalidateQueries({ queryKey: ["admin-album", id] });
    },
  });
  const mutateItems = useMutation({
    mutationFn: (fileIds: string[]) => albumsApi.addItems(id!, fileIds),
    onSuccess: (result) => {
      if (result.duplicates.length) toast.info(t("duplicate"));
      void client.invalidateQueries({ queryKey: ["admin-album", id] });
    },
  });
  const attachTelegramFiles = async (ids: string[]) => {
    const ready = await Promise.all(ids.map(async (fileId) => {
      for (let attempt = 0; attempt < 90; attempt++) {
        try {
          const file = await filesApi.file(fileId);
          if (file.status === "ready") return fileId;
          if (file.status === "failed") return null;
        } catch { /* A queued copy may not be visible yet. */ }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      return null;
    }));
    const available = ready.filter((fileId): fileId is string => !!fileId);
    if (available.length) mutateItems.mutate(available);
    if (available.length !== ids.length) toast.error(t("failed"));
  };
  const reorder = useMutation({
    mutationFn: (ids: string[]) => albumsApi.reorder(id!, ids),
    onError: () => {
      setOrdered(album.data?.items ?? []);
      toast.error(t("saveError"));
    },
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    const from = ordered.findIndex((row) => row.id === event.active.id);
    const to = ordered.findIndex((row) => row.id === event.over?.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(ordered, from, to);
    setOrdered(next);
    reorder.mutate(next.map((row) => row.id));
  };
  const select = (itemId: string, index: number, shift: boolean) => {
    setSelected((old) => {
      if (shift && lastIndex !== null) {
        const range = ordered
          .slice(Math.min(index, lastIndex), Math.max(index, lastIndex) + 1)
          .map((row) => row.id);
        return [...new Set([...old, ...range])];
      }
      return old.includes(itemId)
        ? old.filter((value) => value !== itemId)
        : [...old, itemId];
    });
    setLastIndex(index);
  };
  const removeItem = async (itemId: string) => {
    const result = await albumsApi.removeItem(id!, itemId);
    setOrdered((old) => old.filter((row) => row.id !== itemId));
    toast(t("remove"), result.undo ? {
      action: {
        label: t("undo"),
        onClick: () => {
          void albumsApi
            .undoItem(id!, itemId)
            .then(() =>
              client.invalidateQueries({ queryKey: ["admin-album", id] }),
            );
        },
      },
    } : undefined);
    void client.invalidateQueries({ queryKey: ["admin-album", id] });
  };
  const counts = useMemo(
    () => ({
      photos: ordered.filter((row) => row.kind === "image").length,
      videos: ordered.filter((row) => row.kind === "video").length,
    }),
    [ordered],
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  const syncNow = async (confirmMature = false) => {
    if (!id || id === "new") return;
    try {
      await albumsApi.syncAlbum(id, confirmMature);
      toast.success(t("syncQueued"));
      void client.invalidateQueries({ queryKey: ["admin-album", id] });
    } catch { toast.error(t("syncError")); }
  };
  const pullNew = async () => {
    if (!id || id === "new") return;
    try {
      const job = await albumsApi.pullAlbum(id);
      setPullJobId(job.jobId);
      toast.success(t("pullQueued"));
    } catch { toast.error(t("syncError")); }
  };
  return (
    <div className="w-full space-y-5">
      <Link
        to="/admin/albums"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("back")}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("albumEditor")}</h1>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? t("saving") : t("save")}
        </Button>
      </div>
      <form onSubmit={submit}>
        <Card>
          <CardHeader>
            <CardTitle>{t("title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="album-slug">{t("slug")}</Label>
                <Input
                  id="album-slug"
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="album-model">{t("model")}</Label>
                <select
                  id="album-model"
                  required
                  className="sv-native-select h-10 w-full rounded-xl border border-input bg-background"
                  value={form.modelId}
                  onChange={(e) =>
                    setForm({ ...form, modelId: e.target.value,
                      telegramSyncEnabled: Boolean(models.data?.items.find((row) => row.id === e.target.value)?.telegramChatId) || Boolean(syncSettings.enabled && form.telegramSyncEnabled) })
                  }
                >
                  <option value="">{t("choose")}</option>
                  {models.data?.items.map((row) => (
                    <option value={row.id} key={row.id}>
                      {row.name.en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="album-date">{t("date")}</Label>
                <Input
                  id="album-date"
                  type="date"
                  value={form.albumDate?.slice(0, 10) ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, albumDate: e.target.value || null })
                  }
                />
              </div>
            </div>
            <Tabs defaultValue="en">
              <TabsList>
                <TabsTrigger value="en">{t("english")}</TabsTrigger>
                <TabsTrigger value="km">{t("khmer")}</TabsTrigger>
              </TabsList>
              {(["en", "km"] as const).map((lang) => (
                <TabsContent
                  key={lang}
                  value={lang}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <div className="space-y-2">
                    <Label htmlFor={`album-title-${lang}`}>{t("title")}</Label>
                    <Input
                      id={`album-title-${lang}`}
                      value={form.title[lang]}
                      required={lang === "en"}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          title: { ...form.title, [lang]: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`album-description-${lang}`}>
                      {t("description")}
                    </Label>
                    <Textarea
                      id={`album-description-${lang}`}
                      value={form.description[lang]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          description: {
                            ...form.description,
                            [lang]: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                </TabsContent>
              ))}
            </Tabs>
            <div className="flex flex-wrap gap-2">
              {categories.data?.items.map((row) => (
                <label
                  key={row.id}
                  className="inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm"
                >
                  <Checkbox
                    checked={form.categoryIds.includes(row.id)}
                    onCheckedChange={(checked) =>
                      setForm({
                        ...form,
                        categoryIds: checked
                          ? [...form.categoryIds, row.id]
                          : form.categoryIds.filter(
                              (value) => value !== row.id,
                            ),
                      })
                    }
                  />
                  {row.name.en}
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>{t("rating")}</Label>
                <select
                  className="sv-native-select h-10 w-full rounded-xl border border-input bg-background"
                  value={form.rating}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      rating: e.target.value as AlbumInput["rating"],
                      telegramSyncEnabled: e.target.value === "mature" && !syncSettings.syncMature ? false : form.telegramSyncEnabled,
                    })
                  }
                >
                  <option value="general">{t("general")}</option>
                  <option value="mature">{t("mature")}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("status")}</Label>
                <select
                  className="sv-native-select h-10 w-full rounded-xl border border-input bg-background"
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as AlbumInput["status"],
                    })
                  }
                >
                  <option value="draft">{t("draft")}</option>
                  <option value="published">{t("published")}</option>
                  <option value="scheduled">{t("scheduled")}</option>
                  <option value="hidden">{t("hidden")}</option>
                </select>
              </div>
              {form.status === "scheduled" && (
                <div className="space-y-2">
                  <Label>{t("publishAt")}</Label>
                  <Input
                    type="datetime-local"
                    value={form.publishAt?.slice(0, 16) ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        publishAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      })
                    }
                  />
                </div>
              )}
            </div>
            {form.rating === "mature" && <label className="flex items-start gap-2 text-sm leading-relaxed">
              <Checkbox checked={form.rightsConfirmed ?? false} onCheckedChange={(checked) => setForm({ ...form, rightsConfirmed: checked === true })} />
              <span>{t("rightsConfirmed")}</span>
            </label>}
            {save.isError && (
              <p role="alert" className="text-sm text-destructive">
                {t("saveError")}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={save.isPending}>
                {t("save")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
      <Card>
        <CardHeader><CardTitle>{t("telegramSync")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm"><span>{t("syncEnabled")}</span>
            <Switch checked={form.telegramSyncEnabled ?? false} disabled={(!syncSettings.enabled && !album.data?.model?.telegramChatId && !models.data?.items.some((row) => row.id === form.modelId && row.telegramChatId)) || (form.rating === "mature" && !syncSettings.syncMature && !album.data?.telegramSyncEnabled)}
              onCheckedChange={(checked) => setForm({ ...form, telegramSyncEnabled: checked })} />
          </label>
          {form.rating === "mature" && !syncSettings.syncMature && <p className="text-sm text-muted-foreground">{t("syncMatureSkip")}</p>}
          <p className="text-xs text-muted-foreground">{t("albumCardPreview")}</p>
          <div className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm"><strong>{[form.title.en, form.title.km].filter(Boolean).join(" - ")}</strong>
            {form.description.en && <p>{form.description.en}</p>}{form.description.km && <p>{form.description.km}</p>}
          </div>
          {album.data && <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{t(({ off: "syncStatusOff", pending: "syncStatusPending", synced: "syncStatusSynced", failed: "syncStatusFailed" } as const)[album.data.telegramSyncStatus ?? "off"])}</Badge>
            {album.data.model?.telegramChatId && album.data.telegramTopicId && <a className="text-sm text-primary underline" href={`https://t.me/c/${album.data.model.telegramChatId}/${album.data.telegramTopicId}`} target="_blank" rel="noreferrer">{t("openTelegram")}</a>}
            {form.rating === "mature" && !syncSettings.syncMature ?
              <ConfirmDialog trigger={<Button type="button" size="sm" variant="outline">{t("syncNow")}</Button>} title={t("telegramSync")} description={t("syncMatureWarning")} onConfirm={() => syncNow(true)} /> :
              <Button type="button" size="sm" variant="outline" disabled={!syncSettings.enabled && !album.data.model?.telegramChatId} onClick={() => void syncNow()}>{t(album.data.telegramSyncStatus === "failed" ? "retrySync" : "syncNow")}</Button>}
            <Button type="button" size="sm" variant="outline" disabled={!album.data.telegramTopicId} aria-describedby={album.data.telegramTopicId ? "album-pull-tip" : undefined} onClick={() => void pullNew()}>{t("pullNew")}</Button>
          </div>}
          {album.data?.telegramTopicId && <p id="album-pull-tip" className="text-xs leading-relaxed text-muted-foreground">{t("pullNewTip")}</p>}
          {album.data?.telegramSyncError && <p role="alert" className="text-sm text-destructive">{album.data.telegramSyncError}</p>}
        </CardContent>
      </Card>
      {id !== "new" && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>{t("items")}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("albumItems", counts)} · {t("reorderHint")}
                </p>
              </div>
              <Button onClick={() => setOpen("upload")}>
                <Plus />
                {t("addItems")}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOpen("upload")}
              >
                <Upload />
                {t("uploadDevice")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOpen("telegram")}
              >
                <Send />
                {t("pickTelegram")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOpen("library")}
              >
                <Library />
                {t("pickLibrary")}
              </Button>
            </div>
            {!!selected.length && (
              <div className="flex items-center gap-3 rounded-xl bg-primary/10 p-3">
                <span>{t("selectedCount", { count: selected.length })}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelected([])}
                >
                  {t("clear")}
                </Button>
                <ConfirmDialog trigger={<Button
                  size="sm"
                  variant="destructive"
                >
                  {t("removeSelected")}
                </Button>} title={t("removeSelected")} description={t("confirmRemoveItem")}
                  destructive onConfirm={async () => { await Promise.all(selected.map(removeItem)); setSelected([]); }} />
              </div>
            )}
            {!ordered.length && !upload.tasks.length && (
              <div className="grid place-items-center gap-2 rounded-xl border border-dashed py-12 text-muted-foreground">
                <ImagePlus className="size-8" />
                <p>{t("noItems")}</p>
              </div>
            )}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={onDragEnd}
            >
              <SortableContext
                items={ordered.map((row) => row.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {ordered.map((item, index) => (
                    <SortableTile
                      key={item.id}
                      item={item}
                      index={index}
                      selected={selected.includes(item.id)}
                      onSelect={(shift) => select(item.id, index, shift)}
                      onCaption={() => {
                        setCaptionItem(item);
                        setCaption(item.caption);
                      }}
                      onCover={() => {
                        void albumsApi.cover(id!, item.id).then(() =>
                          client.invalidateQueries({
                            queryKey: ["admin-album", id],
                          }),
                        );
                      }}
                      onRemove={() => {
                        return removeItem(item.id);
                      }}
                    />
                  ))}
                  {upload.tasks
                    .filter(
                      (task) =>
                        task.status !== "cancelled" &&
                        !(
                          task.fileId &&
                          ordered.some((item) => item.fileId === task.fileId)
                        ),
                    )
                    .map((task) => (
                      <div
                        key={task.id}
                        className="overflow-hidden rounded-xl border"
                      >
                        <div className="aspect-square bg-muted">
                          {task.preview && (
                            <img
                              src={task.preview}
                              className="size-full object-cover"
                              alt=""
                            />
                          )}
                        </div>
                        <div className="space-y-2 p-2 text-xs">
                          <p className="truncate">{task.file.name}</p>
                          <Progress
                            value={Math.round(
                              (task.received / task.file.size) * 100,
                            )}
                          />
                          <span>
                            {t(
                              task.status === "uploading"
                                ? "uploadProgress"
                                : task.status,
                              {
                                name: task.file.name,
                                percent: Math.round(
                                  (task.received / task.file.size) * 100,
                                ),
                              },
                            )}
                          </span>
                          {album.data?.uploads?.find(
                            (row) => row.id === task.sessionId,
                          )?.duplicateFileId && (
                            <Badge variant="secondary">{t("duplicate")}</Badge>
                          )}
                          <div className="flex flex-wrap gap-1">
                            {task.status === "uploading" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => upload.pause(task.id)}
                              >
                                {t("pause")}
                              </Button>
                            )}
                            {(task.status === "paused" ||
                              task.status === "failed") && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  upload.resume(task.id, destination)
                                }
                              >
                                {t("retryUpload")}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void upload.cancel(task.id)}
                            >
                              {t("cancelUpload")}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </SortableContext>
            </DndContext>
            {album.data?.uploads?.some((row) => row.status === "queued") && (
              <p className="text-sm text-muted-foreground">{t("processing")}</p>
            )}
            {!!album.data?.uploads?.length && (
              <p aria-live="polite" className="text-xs text-muted-foreground">
                {t("uploadSummary", {
                  complete: album.data.uploads.filter(
                    (row) => row.status === "complete",
                  ).length,
                  failed: album.data.uploads.filter(
                    (row) => row.status === "failed",
                  ).length,
                  duplicates: album.data.uploads.filter(
                    (row) => !!row.duplicateFileId,
                  ).length,
                })}
              </p>
            )}
          </CardContent>
        </Card>
      )}
      <Dialog
        open={open === "upload"}
        onOpenChange={(value) => {
          if (!value) setOpen(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("uploadDevice")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <input
              ref={fileInput}
              type="file"
              accept="image/*,video/*"
              multiple
              className="sr-only"
              onChange={(event) =>
                setPendingFiles(Array.from(event.target.files ?? []))
              }
            />
            <button
              type="button"
              className="grid w-full place-items-center gap-2 rounded-xl border border-dashed p-8 text-sm"
              onClick={() => fileInput.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                setPendingFiles(Array.from(event.dataTransfer.files));
              }}
            >
              <Upload className="size-7" />
              {t("uploadDevice")}
            </button>
            {pendingFiles.length > 0 && (
              <p className="text-sm">
                {t("selectedCount", { count: pendingFiles.length })}
              </p>
            )}
            {(album.data?.model?.telegramChatId || album.data?.telegramSyncEnabled || album.data?.telegramTopicId) ? <div className="space-y-3">
              <p className="rounded-lg border bg-muted p-3 text-sm">{t("syncDestination")} {album.data.model?.name.en} · {form.title.en}</p>
              {!album.data.telegramTopicId && !overrideDestination && <p role="status" className="text-sm text-destructive">{t("topicNotReady")}</p>}
              <label className="flex items-center justify-between gap-3 text-sm"><span>{t("overrideDestination")}</span>
                <Switch checked={overrideDestination} onCheckedChange={setOverrideDestination} /></label>
              {overrideDestination && <DestinationPicker value={destination} onChange={setDestination} />}
            </div> : <DestinationPicker value={destination} onChange={setDestination} />}
            <Button
              disabled={!pendingFiles.length || Boolean((album.data?.model?.telegramChatId || album.data?.telegramSyncEnabled) && !album.data.telegramTopicId && !overrideDestination)}
              onClick={() => {
                upload.add(pendingFiles, { ...destination, overrideDestination });
                setPendingFiles([]);
                setOpen(null);
              }}
            >
              {t("startUpload")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={open === "library"}
        onOpenChange={(value) => {
          if (!value) setOpen(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("pickLibrary")}</DialogTitle>
          </DialogHeader>
          <FilePicker
            label={t("photos")}
            kind="image"
            value={libraryFile}
            onChange={setLibraryFile}
            onSelect={(file) => mutateItems.mutate([file.id])}
            keepOpen
          />
          <FilePicker
            label={t("videos")}
            kind="video"
            value={libraryFile}
            onChange={setLibraryFile}
            onSelect={(file) => mutateItems.mutate([file.id])}
            keepOpen
          />
        </DialogContent>
      </Dialog>
      <Dialog
        open={open === "telegram"}
        onOpenChange={(value) => {
          if (!value) setOpen(null);
        }}
      >
        <DialogContent
          style={{ width: "min(calc(100vw - 1rem), 90rem)", maxWidth: "none" }}
          className="h-[90dvh] overflow-hidden p-2"
          showCloseButton={false}
        >
          <TelegramBrowser
            rememberLastChat
            onClose={() => setOpen(null)}
            onAdded={(ids) => {
                  if (ids.length) void attachTelegramFiles(ids);
            }}
            onCreateAlbum={(ids, title) => {
              if (title && !form.title.en.trim())
                setForm((old) => ({
                  ...old,
                  title: { ...old.title, en: title },
                }));
              if (ids.length) mutateItems.mutate(ids);
            }}
          />
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!captionItem}
        onOpenChange={(value) => {
          if (!value) setCaptionItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("caption")}</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue="en">
            <TabsList>
              <TabsTrigger value="en">{t("english")}</TabsTrigger>
              <TabsTrigger value="km">{t("khmer")}</TabsTrigger>
            </TabsList>
            {(["en", "km"] as const).map((lang) => (
              <TabsContent key={lang} value={lang}>
                <Textarea
                  value={caption[lang]}
                  onChange={(event) =>
                    setCaption({ ...caption, [lang]: event.target.value })
                  }
                  aria-label={t("caption")}
                />
              </TabsContent>
            ))}
          </Tabs>
          <Button
            onClick={() => {
              if (!captionItem) return;
              void albumsApi.caption(id!, captionItem.id, caption).then(() => {
                setCaptionItem(null);
                void client.invalidateQueries({
                  queryKey: ["admin-album", id],
                });
              });
            }}
          >
            {t("save")}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
