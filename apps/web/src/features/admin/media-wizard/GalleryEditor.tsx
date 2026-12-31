import { useCallback, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, rectSortingStrategy } from "@dnd-kit/sortable";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MediaImageKind } from "@streamvault/shared";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
import { DefaultVideoLayout, defaultLayoutIcons } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { ChevronLeft, ChevronRight, GripVertical, Images, MoreHorizontal, Play, UploadCloud } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button";
import { Checkbox } from "../../../components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { Input } from "../../../components/ui/input";
import { Skeleton } from "../../../components/ui/skeleton";
import { FilePicker } from "../FilePicker";
import { TelegramBrowser } from "../../telegram-browser/TelegramBrowser";
import { filesApi } from "../../files/api/filesApi";
import { api } from "../../../lib/apiClient";
import { catalogApi } from "../../catalog/api/catalogApi";
import { streamUrl } from "../../catalog/catalogUtils";
import { uploadImage, validateImage } from "./imageUpload";
import { apiBaseUrl } from "../../../lib/apiBaseUrl";

const base = apiBaseUrl;
interface GalleryImage { id: string; fileId: string; kind: MediaImageKind; sortOrder: number; thumbnailUrl?: string; blurhash?: string | null; translations?: Array<{ locale: string; caption: string }> }
interface Task { id: string; file: File; progress: number; status: "uploading" | "failed"; }
const key = (id: string | null) => ["wizard-images", "media", id] as const;
const imgUrl = (item: GalleryImage) => `${base}${item.thumbnailUrl ?? `/files/${item.fileId}/image`}`;

function Tile({ item, index, selected, onSelect, onOpen, onEdit, onPoster, onBackdrop, onDelete }: {
  item: GalleryImage; index: number; selected: boolean;
  onSelect: (shift: boolean) => void; onOpen: () => void; onEdit: () => void;
  onPoster: () => void; onBackdrop: () => void; onDelete: () => void;
}) {
  const { t } = useTranslation("admin");
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return <article ref={setNodeRef} style={{ transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined, transition }} className={`overflow-hidden rounded-xl border bg-card shadow-sm ${isDragging ? "z-10 opacity-75" : ""}`}>
    <div className="relative aspect-video bg-muted">
      <button type="button" onClick={onOpen} className="size-full focus-visible:outline-2 focus-visible:outline-primary"><img src={imgUrl(item)} alt={t("wizard.images.previewNumber", { number: index + 1 })} loading="lazy" className="size-full object-cover" />{item.kind === MediaImageKind.Video && <span className="absolute inset-0 grid place-items-center bg-black/20 text-white"><Play className="size-9" /></span>}</button>
      <span className="absolute left-2 top-2 rounded-md bg-background/90 px-2 py-0.5 text-xs font-semibold">{index + 1}</span>
      {item.kind === MediaImageKind.Video ? <span className="absolute right-2 top-2 rounded-md bg-background/90 px-2 py-0.5 text-xs">{t("wizard.images.clip")}</span> : index === 0 && <span className="absolute right-2 top-2 rounded-md bg-primary px-2 py-0.5 text-xs text-primary-foreground">{t("wizard.images.cover")}</span>}
    </div>
    <div className="flex items-center gap-1 p-2">
      <Checkbox checked={selected} onClick={(event) => { event.preventDefault(); onSelect(event.shiftKey); }} aria-label={t("wizard.images.selectNumber", { number: index + 1 })} />
      <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners} aria-label={t("wizard.reorderImage", { index: index + 1 })} className="touch-none rounded p-1 text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary"><GripVertical className="size-4" /></button>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{item.translations?.find((row) => row.locale === "en")?.caption || t("wizard.images.noCaption")}</span>
      <DropdownMenu><DropdownMenuTrigger aria-label={t("wizard.images.actions")} className="rounded p-1 focus-visible:outline-2 focus-visible:outline-primary"><MoreHorizontal className="size-4" /></DropdownMenuTrigger><DropdownMenuContent align="end">{([ ["caption",onEdit], ...(item.kind === MediaImageKind.Video ? [] : [["poster",onPoster], ["backdrop",onBackdrop]]), ["delete",onDelete] ] as Array<[string, () => void]>).map(([name, action]) => <DropdownMenuItem key={name} onClick={action} variant={name === "delete" ? "destructive" : "default"}>{t(`wizard.images.${name === "caption" ? "editCaption" : name === "poster" ? "setPoster" : name === "backdrop" ? "setBackdrop" : "delete"}`)}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
    </div>
  </article>;
}

export function GalleryEditor({ id, videoFileId, onPoster, onBackdrop }: { id: string | null; videoFileId: string | null; onPoster: (fileId: string) => void; onBackdrop: (fileId: string) => void }) {
  const { t } = useTranslation("admin");
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const controllers = useRef(new Map<string, AbortController>());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [clipPicker, setClipPicker] = useState(false);
  const [telegram, setTelegram] = useState(false);
  const [edit, setEdit] = useState<GalleryImage | null>(null);
  const [captionEn, setCaptionEn] = useState("");
  const [captionKm, setCaptionKm] = useState("");
  const [view, setView] = useState<number | null>(null);
  const [frameJobId, setFrameJobId] = useState<string | null>(null);
  const [frameSelection, setFrameSelection] = useState<string[]>([]);
  const frames = useQuery({ queryKey: ["wizard-frames", videoFileId, frameJobId], queryFn: async () => (await api.get<{ status: string; progress: number; error: string | null; files: Array<{ id: string; thumbnailUrl: string }> }>(`/admin/files/${videoFileId}/frames/${frameJobId}`)).data, enabled: !!videoFileId && !!frameJobId, refetchInterval: (query) => ["completed", "failed"].includes(query.state.data?.status ?? "") ? false : 2000 });
  const frameStatusText = frames.data?.status === "active" ? t("wizard.images.frameStatus.active") : frames.data?.status === "completed" ? t("wizard.images.frameStatus.completed") : frames.data?.status === "failed" ? t("wizard.images.frameStatus.failed") : t("wizard.images.frameStatus.waiting");
  const gallery = useQuery({ queryKey: key(id), queryFn: async () => (await api.get<GalleryImage[]>(`/admin/catalog/media/${id}/images`)).data, enabled: !!id });
  const all = gallery.data ?? [];
  const images = all.filter((item) => item.kind === MediaImageKind.Screenshot || item.kind === MediaImageKind.Video);
  const clipFileId = view !== null && images[view]?.kind === MediaImageKind.Video ? images[view].fileId : null;
  const clipToken = useQuery({ queryKey: ["wizard-gallery-clip", clipFileId], queryFn: () => catalogApi.streamToken(clipFileId!), enabled: !!clipFileId, staleTime: 0 });
  const refresh = useCallback(() => void client.invalidateQueries({ queryKey: key(id) }), [client, id]);
  const add = useMutation({ mutationFn: async (fileId: string) => { if (!id) return; await api.post(`/admin/catalog/media/${id}/images`, { fileId, kind: MediaImageKind.Screenshot }); }, onSuccess: refresh });
  const addClip = useMutation({ mutationFn: async (fileId: string) => { if (!id) return; await api.post(`/admin/catalog/media/${id}/images`, { fileId, kind: MediaImageKind.Video }); }, onSuccess: refresh });
  const saveCaption = useMutation({ mutationFn: async () => { if (!edit) return; await Promise.all([api.put(`/admin/catalog/images/${edit.id}/captions/en`, { caption: captionEn }), api.put(`/admin/catalog/images/${edit.id}/captions/km`, { caption: captionKm })]); }, onSuccess: () => { refresh(); setEdit(null); } });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const updateTask = (taskId: string, patch: Partial<Task>) => setTasks((old) => old.map((row) => row.id === taskId ? { ...row, ...patch } : row));
  const runUpload = async (file: File, taskId: string) => {
    const issue = validateImage(file);
    if (issue) { updateTask(taskId, { status: "failed" }); toast.error(t(`wizard.images.invalid.${issue}`)); return; }
    const controller = new AbortController(); controllers.current.set(taskId, controller);
    try { const fileId = await uploadImage(file, controller.signal, (progress) => updateTask(taskId, { progress })); await add.mutateAsync(fileId); setTasks((old) => old.filter((row) => row.id !== taskId)); }
    catch { if (!controller.signal.aborted) { updateTask(taskId, { status: "failed" }); toast.error(t("wizard.images.uploadFailed")); } }
    finally { controllers.current.delete(taskId); }
  };
  const uploadFiles = (files: File[]) => { if (!id) return; for (const file of files) { const taskId = crypto.randomUUID(); setTasks((old) => [...old, { id: taskId, file, progress: 0, status: "uploading" }]); void runUpload(file, taskId); } };
  const deleteImages = async (ids: string[]) => {
    if (!ids.length) return;
    const before = client.getQueryData<GalleryImage[]>(key(id)) ?? [];
    client.setQueryData<GalleryImage[]>(key(id), before.filter((item) => !ids.includes(item.id)));
    setSelected([]);
    try { await Promise.all(ids.map((imageId) => api.delete(`/admin/catalog/images/${imageId}`)));
      toast.success(t("wizard.images.deleted", { count: ids.length }), { action: { label: t("wizard.images.undo"), onClick: () => { void Promise.all(ids.map((imageId) => api.post(`/admin/catalog/images/${imageId}/restore`))).then(refresh).catch(() => toast.error(t("media.actionError"))); } } });
    } catch { client.setQueryData(key(id), before); toast.error(t("media.actionError")); }
    refresh();
  };
  const onDragEnd = (event: DragEndEvent) => {
    if (!id || !event.over || event.active.id === event.over.id) return;
    const from = images.findIndex((row) => row.id === event.active.id), to = images.findIndex((row) => row.id === event.over?.id);
    if (from < 0 || to < 0) return;
    const moved = arrayMove(images, from, to);
    const previous = all;
    client.setQueryData(key(id), [...all.filter((row) => row.kind !== MediaImageKind.Screenshot && row.kind !== MediaImageKind.Video), ...moved]);
    void api.patch(`/admin/catalog/media/${id}/images/reorder`, { ids: [...all.filter((row) => row.kind !== MediaImageKind.Screenshot && row.kind !== MediaImageKind.Video).map((row) => row.id), ...moved.map((row) => row.id)] }).then(refresh).catch(() => { client.setQueryData(key(id), previous); toast.error(t("media.actionError")); });
  };
  const toggle = (imageId: string, index: number, shift: boolean) => { setSelected((old) => { if (shift && anchor !== null) { const span = images.slice(Math.min(anchor, index), Math.max(anchor, index) + 1).map((row) => row.id); return [...new Set([...old, ...span])]; } return old.includes(imageId) ? old.filter((value) => value !== imageId) : [...old, imageId]; }); setAnchor(index); };
  return <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4" onPaste={(event) => { const files = Array.from(event.clipboardData.files); if (files.length) { event.preventDefault(); uploadFiles(files); } }}>
    <div><h3 className="text-lg font-semibold">{t("wizard.images.gallery")}</h3><p className="text-sm text-muted-foreground">{t("wizard.images.galleryHelp")}</p></div>
    <div className="rounded-xl border-2 border-dashed bg-muted/25 p-6 text-center" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); uploadFiles(Array.from(event.dataTransfer.files)); }}>
      <UploadCloud className="mx-auto mb-2 size-7 text-primary" /><p className="text-sm">{t("wizard.images.galleryDrop")}</p><Button type="button" variant="outline" className="mt-3" disabled={!id} onClick={() => input.current?.click()}>{t("wizard.images.chooseImages")}</Button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(event) => { uploadFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
    </div>
    <div className="grid min-w-0 gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))" }}><Button type="button" size="sm" variant="outline" className="h-auto min-h-9 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug" disabled={!id} onClick={() => setPicker((old) => !old)}>{t("wizard.images.addLibrary")}</Button><Button type="button" size="sm" variant="outline" className="h-auto min-h-9 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug" disabled={!id} onClick={() => setTelegram(true)}>{t("wizard.images.addTelegram")}</Button><Button type="button" size="sm" variant="outline" className="h-auto min-h-9 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug" disabled={!videoFileId} onClick={() => { if (!videoFileId) return; void api.post<{ jobId: string }>(`/admin/files/${videoFileId}/frames`, { count: 6 }).then((result) => { setFrameSelection([]); setFrameJobId(result.data.jobId); }).catch(() => toast.error(t("media.actionError"))); }}>{t("wizard.images.generate")}</Button></div>
    {frameJobId && <div className="space-y-3 rounded-lg border p-3"><p className="text-sm">{t("wizard.images.generatedFrames")} · {frameStatusText} {frames.data?.progress ?? 0}%</p>{(frames.isError || frames.data?.error) && <p role="alert" className="text-sm text-destructive">{t("wizard.images.framesFailed")}</p>}<div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{frames.data?.files.map((frame) => <label key={frame.id} className="relative cursor-pointer overflow-hidden rounded border"><img src={`${base}${frame.thumbnailUrl}`} alt="" className="aspect-video w-full object-cover" /><Checkbox checked={frameSelection.includes(frame.id)} onCheckedChange={(checked) => setFrameSelection((old) => checked ? [...old, frame.id] : old.filter((value) => value !== frame.id))} className="absolute left-1 top-1 bg-background" /><span className="sr-only">{t("wizard.images.selectFrame")}</span></label>)}</div><Button type="button" size="sm" disabled={!frameSelection.length || add.isPending} onClick={() => { void Promise.all(frameSelection.map((fileId) => add.mutateAsync(fileId))).then(() => { setFrameSelection([]); toast.success(t("wizard.images.framesAdded")); }).catch(() => toast.error(t("media.actionError"))); }}>{t("wizard.images.addSelected")}</Button></div>}
    {picker && <FilePicker label={t("wizard.images.addLibrary")} kind="image" value={null} keepOpen onChange={(fileId) => { if (fileId) void add.mutateAsync(fileId); }} />}
    <Button type="button" variant="outline" disabled={!id} onClick={() => setClipPicker((old) => !old)}>{t("wizard.images.addClip")}</Button>
    {clipPicker && <FilePicker label={t("wizard.images.addClip")} kind="video" value={null} keepOpen onChange={(fileId) => { if (fileId) void addClip.mutateAsync(fileId).catch(() => toast.error(t("wizard.images.clipInvalid"))); }} />}
    {tasks.map((task) => <div key={task.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border p-2 text-sm"><span className="min-w-0 truncate">{task.file.name}</span><span>{task.progress}%</span><progress value={task.progress} max="100" className="w-full min-w-0 accent-primary" />{task.status === "failed" ? <Button type="button" size="sm" variant="outline" className="h-auto min-h-8 min-w-0 whitespace-normal px-2 py-1 leading-snug" onClick={() => { updateTask(task.id, { status: "uploading", progress: 0 }); void runUpload(task.file, task.id); }}>{t("wizard.images.retry")}</Button> : <Button type="button" size="sm" variant="ghost" className="h-auto min-h-8 min-w-0 whitespace-normal px-2 py-1 leading-snug" onClick={() => { controllers.current.get(task.id)?.abort(); setTasks((old) => old.filter((row) => row.id !== task.id)); }}>{t("wizard.images.cancel")}</Button>}</div>)}
    {gallery.isPending && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((value) => <Skeleton key={value} className="aspect-video rounded-xl" />)}</div>}
    {gallery.isError && <div role="alert" className="rounded-lg border border-destructive p-4 text-sm text-destructive">{t("media.loadError")} <Button type="button" size="sm" onClick={() => void gallery.refetch()}>{t("wizard.images.retry")}</Button></div>}
    {!gallery.isPending && !gallery.isError && images.length === 0 && <div className="rounded-xl border bg-muted/25 p-8 text-center"><Images className="mx-auto mb-2 size-7 text-muted-foreground" /><p className="font-medium">{t("wizard.images.empty")}</p><p className="text-sm text-muted-foreground">{t("wizard.images.emptyHelp")}</p></div>}
    {images.length > 0 && <><div className="grid min-w-0 gap-2 text-sm sm:flex sm:flex-wrap sm:items-center sm:justify-between"><span>{t("wizard.images.count", { count: images.length })}</span><div className="grid min-w-0 gap-2 sm:flex sm:flex-wrap sm:items-center"><Button type="button" size="sm" variant="outline" className="h-auto min-h-8 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug" onClick={() => setSelected(selected.length === images.length ? [] : images.map((item) => item.id))}>{t("wizard.images.selectAll")}</Button>{selected.length > 0 && <><span>{t("wizard.images.selected", { count: selected.length })}</span><Button type="button" size="sm" variant="destructive" className="h-auto min-h-8 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug" onClick={() => void deleteImages(selected)}>{t("wizard.images.deleteSelected")}</Button></>}</div></div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}><SortableContext items={images.map((item) => item.id)} strategy={rectSortingStrategy}><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{images.map((item, index) => <Tile key={item.id} item={item} index={index} selected={selected.includes(item.id)} onSelect={(shift) => toggle(item.id, index, shift)} onOpen={() => setView(index)} onEdit={() => { setEdit(item); setCaptionEn(item.translations?.find((row) => row.locale === "en")?.caption ?? ""); setCaptionKm(item.translations?.find((row) => row.locale === "km")?.caption ?? ""); }} onPoster={() => onPoster(item.fileId)} onBackdrop={() => onBackdrop(item.fileId)} onDelete={() => void deleteImages([item.id])} />)}</div></SortableContext></DndContext></>}
    <Dialog open={!!edit} onOpenChange={(open) => { if (!open) setEdit(null); }}><DialogContent><DialogHeader><DialogTitle>{t("wizard.images.editCaption")}</DialogTitle><DialogDescription>{t("wizard.images.captionHelp")}</DialogDescription></DialogHeader><label className="block min-w-0 space-y-1 text-sm"><span className="block">{t("wizard.images.captionEn")}</span><Input maxLength={255} value={captionEn} onChange={(event) => setCaptionEn(event.target.value)} /></label><label className="block min-w-0 space-y-1 text-sm"><span className="block">{t("wizard.images.captionKm")}</span><Input maxLength={255} value={captionKm} onChange={(event) => setCaptionKm(event.target.value)} /></label><DialogFooter><Button type="button" disabled={saveCaption.isPending} onClick={() => void saveCaption.mutateAsync()}>{t("media.save")}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={view !== null} onOpenChange={(open) => { if (!open) setView(null); }}><DialogContent className="sm:max-w-4xl"><DialogHeader><DialogTitle>{t("wizard.images.preview")}</DialogTitle></DialogHeader>{view !== null && images[view] && <>{images[view].kind === MediaImageKind.Video ? clipToken.data ? <MediaPlayer key={images[view].id} src={streamUrl(clipToken.data.hlsUrl ?? clipToken.data.url)} playsInline className="w-full"><MediaProvider /><DefaultVideoLayout icons={defaultLayoutIcons} /></MediaPlayer> : <Skeleton className="aspect-video w-full" /> : <img src={`${base}/files/${images[view].fileId}/image`} alt="" className="max-h-[65vh] w-full object-contain" />}<div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2"><Button type="button" variant="outline" size="icon-sm" aria-label={t("media.previous")} disabled={view === 0} onClick={() => setView(view - 1)}><ChevronLeft className="size-4" /></Button><div className="min-w-0 break-words text-center text-sm"><p>{images[view].translations?.find((row) => row.locale === "en")?.caption}</p><p lang="km" className="leading-[1.6]">{images[view].translations?.find((row) => row.locale === "km")?.caption}</p></div><Button type="button" variant="outline" size="icon-sm" aria-label={t("media.next")} disabled={view === images.length - 1} onClick={() => setView(view + 1)}><ChevronRight className="size-4" /></Button></div></>}</DialogContent></Dialog>
    <Dialog open={telegram} onOpenChange={setTelegram}><DialogContent style={{ width: "min(calc(100vw - 1rem), 90rem)", maxWidth: "none" }} className="h-[90vh] overflow-hidden p-0" showCloseButton={false}><DialogHeader className="sr-only"><DialogTitle>{t("wizard.images.addTelegram")}</DialogTitle></DialogHeader><TelegramBrowser onClose={() => setTelegram(false)} onAdded={(ids) => { void Promise.all(ids.map(async (fileId) => { const file = await filesApi.file(fileId); if (file.mime.startsWith("image/")) await add.mutateAsync(fileId); else if (file.mime.startsWith("video/")) await addClip.mutateAsync(fileId); })).catch(() => toast.error(t("wizard.images.clipInvalid"))); setTelegram(false); }} /></DialogContent></Dialog>
  </section>;
}
