import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ImageOff, Plus, Search, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PageHeader } from "../../components/admin/PageHeader";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent } from "../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs";
import { Textarea } from "../../components/ui/textarea";
import { Switch } from "../../components/ui/switch";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { useFile } from "../files/api/hooks";
import { filesApi } from "../files/api/filesApi";
import { TelegramBrowser } from "../telegram-browser/TelegramBrowser";
import {
  albumsApi,
  type AlbumCategory,
  type AlbumModel,
  type CategoryInput,
  type ModelInput,
} from "./albumsApi";
import { useAdminAlbums, useAdminCategories, useAdminModels, useTelegramModelFolders } from "./hooks";
import { apiBaseUrl } from "../../lib/apiBaseUrl";
import { LibraryImageDialog } from "./LibraryImageDialog";

type Editor =
  | { kind: "model"; value?: AlbumModel }
  | { kind: "category"; value?: AlbumCategory }
  | null;
const emptyText = () => ({ en: "", km: "" });

function TaxonomyImagePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { t } = useTranslation("albums");
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [error, setError] = useState(false);
  const selected = useFile(value);
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3">
      <p className="text-sm font-semibold">{label}</p>
      <div className="flex min-h-32 items-center justify-center overflow-hidden rounded-lg border bg-muted/30">
        {value ? <img src={`${apiBaseUrl}/files/${value}/${selected.data?.thumbnailFileId ? "thumbnail" : "image"}`} alt={label} className="max-h-44 w-full object-contain" /> : <div className="flex flex-col items-center gap-1 text-muted-foreground"><ImageOff className="size-8" /><span className="text-xs">{t("libraryNoSelection")}</span></div>}
      </div>
      {selected.data && <p className="truncate text-xs text-muted-foreground" title={selected.data.name}>{selected.data.name}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setLibraryOpen(true)}>{t("pickLibrary")}</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => { setError(false); setTelegramOpen(true); }}>{t("pickTelegramImage")}</Button>
        {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>{t("remove")}</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{t("imageOnly")}</p>}
      <LibraryImageDialog open={libraryOpen} onOpenChange={setLibraryOpen} value={value} onChange={onChange} />
      <Dialog open={telegramOpen} onOpenChange={setTelegramOpen}>
        <DialogContent
          style={{ width: "min(calc(100vw - 1rem), 90rem)", maxWidth: "none" }}
          className="h-[90dvh] overflow-hidden p-0"
          showCloseButton={false}
        >
          <DialogHeader className="sr-only"><DialogTitle>{t("pickTelegramImage")}</DialogTitle></DialogHeader>
          <TelegramBrowser
            rememberLastChat
            mediaType="photo"
            singleSelect
            selectLabel={t("choose")}
            onClose={() => setTelegramOpen(false)}
            onAdded={(ids) => {
              const id = ids[0];
              if (!id) return;
              void filesApi.file(id).then((file) => {
                if (!file.mime.startsWith("image/")) {
                  setError(true);
                  return;
                }
                onChange(id);
                setTelegramOpen(false);
              }).catch(() => setError(true));
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TaxonomyEditor({
  editor,
  close,
}: {
  editor: Exclude<Editor, null>;
  close: () => void;
}) {
  const { t } = useTranslation("albums");
  const client = useQueryClient();
  const syncSettings = useSiteSettings().telegramSync;
  const telegramFolders = useTelegramModelFolders(editor.kind === "model");
  const [slug, setSlug] = useState(editor.value?.slug ?? "");
  const [name, setName] = useState(editor.value?.name ?? emptyText());
  const [bio, setBio] = useState(
    editor.kind === "model" ? (editor.value?.bio ?? emptyText()) : emptyText(),
  );
  const [avatarFileId, setAvatarFileId] = useState(
    editor.kind === "model" ? (editor.value?.avatarFileId ?? null) : null,
  );
  const [coverFileId, setCoverFileId] = useState(
    editor.value?.coverFileId ?? null,
  );
  const [status, setStatus] = useState<"draft" | "published">(
    editor.value?.status ?? "draft",
  );
  const [contentRating, setContentRating] = useState<"general" | "mature">(
    editor.kind === "model" ? editor.value?.contentRating ?? "general" : "general",
  );
  const [telegramSyncEnabled, setTelegramSyncEnabled] = useState(
    editor.kind === "model" ? editor.value?.telegramSyncEnabled ?? (syncSettings.enabled && editor.value?.contentRating !== "mature") : false,
  );
  const [telegramFolderId, setTelegramFolderId] = useState<number | null>(
    editor.kind === "model" ? editor.value?.telegramFolderId ?? null : null,
  );
  const [telegramArchive, setTelegramArchive] = useState(
    editor.kind === "model" ? editor.value?.telegramArchive ?? true : true,
  );
  const syncModel = async (confirmMature = false) => {
    if (editor.kind !== "model" || !editor.value) return;
    try {
      await albumsApi.syncModel(editor.value.id, confirmMature);
      toast.success(t("syncQueued"));
      void client.invalidateQueries({ queryKey: ["admin-album-models"] });
    } catch { toast.error(t("syncError")); }
  };
  const save = useMutation({
    mutationFn: async () =>
      editor.kind === "model"
        ? albumsApi.saveModel(
            {
              slug,
              name,
              bio,
              avatarFileId,
              coverFileId,
              status,
              contentRating,
              telegramSyncEnabled,
              telegramFolderId,
              telegramArchive,
            } satisfies ModelInput,
            editor.value?.id,
          )
        : albumsApi.saveCategory(
            { slug, name, coverFileId, status } satisfies CategoryInput,
            editor.value?.id,
          ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-album-models"] });
      void client.invalidateQueries({ queryKey: ["admin-album-categories"] });
      close();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent style={{ width: "min(calc(100vw - 1rem), 68rem)", maxWidth: "none" }} className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-5 py-4 sm:px-6">
          <DialogTitle>
            {t(editor.kind === "model" ? "models" : "categories")}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)]">
            <div className="min-w-0 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="album-taxonomy-slug">{t("slug")}</Label>
            <Input
              id="album-taxonomy-slug"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
          </div>
          <Tabs defaultValue="en">
            <TabsList>
              <TabsTrigger value="en">{t("english")}</TabsTrigger>
              <TabsTrigger value="km">{t("khmer")}</TabsTrigger>
            </TabsList>
            {(["en", "km"] as const).map((lang) => (
              <TabsContent value={lang} key={lang} className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor={`album-name-${lang}`}>{t("name")}</Label>
                  <Input
                    id={`album-name-${lang}`}
                    required={lang === "en"}
                    value={name[lang]}
                    onChange={(e) =>
                      setName({ ...name, [lang]: e.target.value })
                    }
                  />
                </div>
                {editor.kind === "model" && (
                  <div className="space-y-2">
                    <Label htmlFor={`album-bio-${lang}`}>{t("bio")}</Label>
                    <Textarea
                      id={`album-bio-${lang}`}
                      value={bio[lang]}
                      onChange={(e) =>
                        setBio({ ...bio, [lang]: e.target.value })
                      }
                    />
                  </div>
                )}
              </TabsContent>
            ))}
          </Tabs>
            </div>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {editor.kind === "model" && (
                <TaxonomyImagePicker label={t("avatar")} value={avatarFileId} onChange={setAvatarFileId} />
              )}
              <TaxonomyImagePicker label={t("cover")} value={coverFileId} onChange={setCoverFileId} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t("status")}</Label>
            <select
              className="sv-native-select h-10 w-full rounded-xl border border-input bg-background"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as "draft" | "published")
              }
            >
              <option value="draft">{t("draft")}</option>
              <option value="published">{t("published")}</option>
            </select>
          </div>
          {editor.kind === "model" && (
            <div className="space-y-3 rounded-xl border p-4">
              <h3 className="font-semibold">{t("telegramSync")}</h3>
              <div className="space-y-2"><Label>{t("rating")}</Label>
                <select className="sv-native-select h-10 w-full rounded-xl border border-input bg-background" value={contentRating}
                  onChange={(event) => setContentRating(event.target.value as "general" | "mature")}>
                  <option value="general">{t("general")}</option><option value="mature">{t("mature")}</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-3 text-sm"><span>{t("syncEnabled")}</span>
                <Switch checked={telegramSyncEnabled} onCheckedChange={setTelegramSyncEnabled} disabled={(!syncSettings.enabled && !editor.value?.telegramChatId) || (contentRating === "mature" && !syncSettings.syncMature)} />
              </label>
              {!syncSettings.enabled && !editor.value?.telegramChatId && <p className="text-xs text-muted-foreground">{t("syncGloballyDisabled")}</p>}
              <div className="space-y-2"><Label htmlFor="model-telegram-folder">{t("telegramFolder")}</Label>
                <select id="model-telegram-folder" className="sv-native-select h-10 w-full rounded-xl border border-input bg-background px-3" value={telegramFolderId ?? "none"}
                  onChange={(event) => setTelegramFolderId(event.target.value === "none" ? null : Number(event.target.value))} disabled={telegramFolders.isPending}>
                  <option value="none">{t("telegramNoFolder")}</option>
                  {telegramFolders.data?.map((folder) => <option key={folder.id} value={folder.id}>{folder.emoji ? `${folder.emoji} ` : ""}{folder.title}</option>)}
                </select>
                {telegramFolders.isError && <p role="alert" className="text-xs text-destructive">{t("telegramFoldersError")}</p>}
              </div>
              <label className="flex items-center justify-between gap-3 text-sm"><span>{t("telegramArchive")}</span>
                <Switch checked={telegramArchive} onCheckedChange={setTelegramArchive} />
              </label>
              <p className="text-xs text-muted-foreground">{t("telegramCoverInfo")}</p>
              {contentRating === "mature" && !syncSettings.syncMature && <p className="text-sm text-muted-foreground">{t("syncMatureSkip")}</p>}
              <p className="text-xs text-muted-foreground">{t("modelCardPreview")}</p>
              <div className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">
                <strong>{[name.en, name.km].filter(Boolean).join(" - ")}</strong><br />{bio.en}{bio.km && <>{"\n"}{bio.km}</>}
              </div>
              {editor.value && <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{t(({ off: "syncStatusOff", pending: "syncStatusPending", synced: "syncStatusSynced", failed: "syncStatusFailed" } as const)[editor.value.telegramSyncStatus ?? "off"])}</Badge>
                {editor.value.telegramChatId && <a className="text-sm text-primary underline" href={`https://t.me/c/${editor.value.telegramChatId}/${editor.value.telegramCardMessageId ?? 1}`} target="_blank" rel="noreferrer">{t("openTelegram")}</a>}
                {contentRating === "mature" && !syncSettings.syncMature ?
                  <ConfirmDialog trigger={<Button type="button" size="sm" variant="outline">{t("syncNow")}</Button>} title={t("telegramSync")} description={t("syncMatureWarning")} onConfirm={() => syncModel(true)} /> :
                  <Button type="button" size="sm" variant="outline" disabled={!syncSettings.enabled && !editor.value.telegramChatId} onClick={() => void syncModel()}>{t(editor.value.telegramSyncStatus === "failed" ? "retrySync" : "syncNow")}</Button>}
                <Button type="button" size="sm" variant="outline" disabled={!editor.value.telegramChatId} onClick={() => void albumsApi.pullModel(editor.value!.id).then(() => toast.success(t("pullQueued"))).catch(() => toast.error(t("syncError")))}>{t("pullAll")}</Button>
              </div>}
              {editor.value?.telegramSyncError && <p role="alert" className="text-sm text-destructive">{editor.value.telegramSyncError}</p>}
            </div>
          )}
          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t("saveError")}
            </p>
          )}
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t bg-background p-4 sm:px-6">
            <Button type="button" variant="outline" onClick={close}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? t("saving") : t("save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AdminAlbumsPage() {
  const { t, i18n } = useTranslation("albums");
  const lang = i18n.language.startsWith("km") ? "km" : "en";
  const [tab, setTab] = useState("albums");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor>(null);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [telegramModelId, setTelegramModelId] = useState("");
  const navigate = useNavigate();
  const albums = useAdminAlbums(q, status, page);
  const models = useAdminModels(q, status);
  const categories = useAdminCategories(q, status);
  const availableModels = useAdminModels();
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: ({ kind, id }: { kind: string; id: string }) =>
      kind === "model"
        ? albumsApi.deleteModel(id)
        : kind === "category"
          ? albumsApi.deleteCategory(id)
          : albumsApi.deleteAlbum(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-albums"] });
      void client.invalidateQueries({ queryKey: ["admin-album-models"] });
      void client.invalidateQueries({ queryKey: ["admin-album-categories"] });
    },
  });
  const createFromTelegram = useMutation({
    mutationFn: async ({ ids, title }: { ids: string[]; title: string }) => {
      const name = title.trim().slice(0, 255) || t("albums");
      const base =
        name
          .toLowerCase()
          .normalize("NFKD")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "telegram-album";
      const created = await albumsApi.saveAlbum({
        slug: `${base.slice(0, 160).replace(/-$/, "")}-${crypto.randomUUID().slice(0, 6)}`,
        modelId: telegramModelId,
        title: { en: name, km: "" },
        description: { en: "", km: "" },
        albumDate: null,
        rating: "general",
        status: "draft",
        publishAt: null,
        categoryIds: [],
      });
      await albumsApi.addItems(created.id, ids);
      return created.id;
    },
    onSuccess: (id) => {
      setTelegramOpen(false);
      void navigate(`/admin/albums/${id}/edit`);
    },
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("albums")}
        description={t("subtitle")}
        actions={
          <Button
            onClick={() =>
              tab === "albums"
                ? undefined
                : setEditor({ kind: tab === "models" ? "model" : "category" })
            }
            render={
              tab === "albums" ? <Link to="/admin/albums/new" /> : undefined
            }
          >
            <Plus />
            {t(
              tab === "albums"
                ? "createAlbum"
                : tab === "models"
                  ? "createModel"
                  : "createCategory",
            )}
          </Button>
        }
      />
      {tab === "albums" && (
        <Button variant="outline" onClick={() => setTelegramOpen(true)}>
          <Send />
          {t("createFromTelegram")}
        </Button>
      )}
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value);
          setStatus("");
          setPage(1);
        }}
      >
        <TabsList>
          {(["models", "albums", "categories"] as const).map((value) => (
            <TabsTrigger value={value} key={value}>
              {t(value)}
            </TabsTrigger>
          ))}
        </TabsList>
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-48 flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t("search")}
                  aria-label={t("search")}
                />
              </div>
              <select
                className="sv-native-select h-10 rounded-xl border border-input bg-background"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                aria-label={t("status")}
              >
                <option value="">{t("all")}</option>
                {(tab === "albums"
                  ? (["draft", "scheduled", "published", "hidden"] as const)
                  : (["draft", "published"] as const)
                ).map((value) => (
                  <option value={value} key={value}>
                    {t(value)}
                  </option>
                ))}
              </select>
            </div>
            <TabsContent value="albums">
              {albums.isError && (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                  <span>{t("loadError")}</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => void albums.refetch()}>
                    {t("retry")}
                  </Button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="p-3">{t("title")}</th>
                      <th className="p-3">{t("status")}</th>
                      <th className="p-3">{t("rating")}</th>
                      <th className="p-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {albums.data?.items.map((row) => (
                      <tr className="border-b last:border-0" key={row.id}>
                        <td className="p-3 font-medium">
                          <Link
                            className="hover:text-primary"
                            to={`/admin/albums/${row.id}/edit`}
                          >
                            {row.title[lang] || row.title.en}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {row.slug}
                          </span>
                        </td>
                        <td className="p-3">
                          <Badge variant="secondary">{t(row.status)}</Badge>
                        </td>
                        <td className="p-3">{t(row.rating)}</td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            render={
                              <Link to={`/admin/albums/${row.id}/edit`} />
                            }
                          >
                            {t("edit")}
                          </Button>
                          <ConfirmDialog trigger={<Button size="sm" variant="ghost">{t("delete")}</Button>} title={t("delete")} description={t("confirmDeleteAlbum")} destructive onConfirm={async () => { await remove.mutateAsync({ kind: "album", id: row.id }); }} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {albums.isPending && (
                <p className="p-4 text-muted-foreground">{t("loadingMore")}</p>
              )}
              {!albums.isPending && !albums.isError && !albums.data?.items.length && (
                <p className="p-4 text-muted-foreground">{t("empty")}</p>
              )}
              <div className="flex justify-end gap-2 pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t("previous")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    !albums.data ||
                    page * albums.data.limit >= albums.data.total
                  }
                  onClick={() => setPage(page + 1)}
                >
                  {t("next")}
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="models">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {models.data?.items.map((row) => (
                  <Card key={row.id} className="overflow-hidden">
                    {row.coverFileId && <img src={`${apiBaseUrl}/files/${row.coverFileId}/image`} alt="" loading="lazy" className="aspect-[3/1] w-full object-cover" />}
                    <CardContent className="flex items-center gap-3 p-4">
                      {row.avatarFileId ? (
                        <img
                          src={`${apiBaseUrl}/files/${row.avatarFileId}/image`}
                          className="size-12 rounded-full object-cover"
                          alt=""
                        />
                      ) : (
                        <div className="size-12 rounded-full bg-primary/20" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">
                          {row.name[lang] || row.name.en}
                        </p>
                        <Badge variant="secondary">{t(row.status)}</Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditor({ kind: "model", value: row })}
                      >
                        {t("edit")}
                      </Button>
                      <ConfirmDialog trigger={<Button size="sm" variant="ghost">{t("delete")}</Button>} title={t("delete")} description={t("confirmDelete")} destructive onConfirm={async () => { await remove.mutateAsync({ kind: "model", id: row.id }); }} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="categories">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categories.data?.items.map((row) => (
                  <Card key={row.id}>
                    <CardContent className="flex items-center gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">
                          {row.name[lang] || row.name.en}
                        </p>
                        <Badge variant="secondary">{t(row.status)}</Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setEditor({ kind: "category", value: row })
                        }
                      >
                        {t("edit")}
                      </Button>
                      <ConfirmDialog trigger={<Button size="sm" variant="ghost">{t("delete")}</Button>} title={t("delete")} description={t("confirmDelete")} destructive onConfirm={async () => { await remove.mutateAsync({ kind: "category", id: row.id }); }} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
      {editor && (
        <TaxonomyEditor
          key={`${editor.kind}-${editor.value?.id ?? "new"}`}
          editor={editor}
          close={() => setEditor(null)}
        />
      )}
      <Dialog open={telegramOpen} onOpenChange={setTelegramOpen}>
        <DialogContent
          style={{ width: "min(calc(100vw - 1rem), 90rem)", maxWidth: "none" }}
          className="flex h-[90dvh] flex-col overflow-hidden p-3"
          showCloseButton={false}
        >
          <DialogHeader className="flex-row items-center justify-between gap-3">
            <DialogTitle>{t("createFromTelegram")}</DialogTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setTelegramOpen(false)}
            >
              {t("close")}
            </Button>
          </DialogHeader>
          <select
            className="sv-native-select h-10 shrink-0 rounded-xl border border-input bg-background"
            value={telegramModelId}
            onChange={(event) => setTelegramModelId(event.target.value)}
            aria-label={t("model")}
          >
            <option value="">{t("model")}</option>
            {availableModels.data?.items.map((model) => (
              <option value={model.id} key={model.id}>
                {model.name[lang] || model.name.en}
              </option>
            ))}
          </select>
          {!availableModels.data?.items.length && (
            <p className="text-sm text-muted-foreground">{t("noModels")}</p>
          )}
          {createFromTelegram.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t("saveError")}
            </p>
          )}
          {createFromTelegram.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("saving")}
            </p>
          )}
          {telegramModelId && (
            <div
              className={`min-h-0 flex-1 ${createFromTelegram.isPending ? "pointer-events-none opacity-60" : ""}`}
            >
              <TelegramBrowser
                rememberLastChat
                showCloseButton={false}
                onClose={() => setTelegramOpen(false)}
                onCreateAlbum={(ids, title) =>
                  createFromTelegram.mutate({ ids, title })
                }
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
