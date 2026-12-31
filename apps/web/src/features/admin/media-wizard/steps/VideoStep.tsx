import { useEffect, useRef, useState } from "react";
import { Film, FolderOpen, Upload, Send, Pause, Play, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../../components/ui/button";
import { Card, CardContent } from "../../../../components/ui/card";
import { Progress } from "../../../../components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Badge } from "../../../../components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { MediaType } from "@streamvault/shared";
import { FilePicker } from "../../FilePicker";
import { SeriesVideoList } from "../../SeriesVideoList";
import { SeasonManager } from "../../SeasonManager";
import { TelegramBrowser } from "../../../telegram-browser/TelegramBrowser";
import { useUploadQueue, type QueueItem } from "../../../files/useUploadQueue";
import { useFile } from "../../../files/api/hooks";
import { filesApi } from "../../../files/api/filesApi";
import type { MediaDraft } from "../useMediaDraft";
import { apiBaseUrl } from "../../../../lib/apiBaseUrl";

const base = apiBaseUrl;
function UploadProgress({ item, upload }: { item: QueueItem; upload: ReturnType<typeof useUploadQueue> }) {
  const { t } = useTranslation("admin");
  const file = useFile(item.fileId);
  const status = item.status === "processing" && file.data?.status === "ready" ? "ready" :
    item.status === "processing" && file.data?.status === "failed" ? "failed" : item.status;
  const [speed, setSpeed] = useState(0);
  const previous = useRef({ bytes: item.receivedBytes, at: Date.now() });
  useEffect(() => {
    const now = Date.now();
    const delta = Math.max(0, item.receivedBytes - previous.current.bytes);
    if (delta > 0) setSpeed(delta / Math.max(0.1, (now - previous.current.at) / 1000));
    previous.current = { bytes: item.receivedBytes, at: now };
  }, [item.receivedBytes]);
  const percent = item.file.size ? Math.round(item.receivedBytes / item.file.size * 100) : 0;
  const remaining = speed > 0 ? Math.ceil((item.file.size - item.receivedBytes) / speed) : null;
  return <div className="rounded-lg border bg-card p-3"><div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm font-medium">{item.file.name}</span>
    <div className="flex shrink-0 gap-1">{item.status === "uploading" && <Button type="button" variant="ghost" size="icon-sm" aria-label={t("files.pause")} onClick={() => upload.pause(item.id)}><Pause className="size-4" /></Button>}
      {item.status === "paused" && <Button type="button" variant="ghost" size="icon-sm" aria-label={t("files.resume")} onClick={() => upload.resume(item.id)}><Play className="size-4" /></Button>}
      {status === "failed" && <Button type="button" size="sm" variant="outline" onClick={() => void upload.retry(item.id)}>{t("files.retry")}</Button>}
      <Button type="button" variant="ghost" size="icon-sm" aria-label={t("files.cancel")} onClick={() => void upload.cancel(item.id)}><X className="size-4" /></Button></div></div>
    <Progress className="mt-2 h-2" value={percent} /><p className="mt-1 text-xs text-muted-foreground">{t(`files.queueStatus.${status}`)} · {percent}%
      {speed > 0 && ` · ${(speed / 1048576).toFixed(1)} ${t("wizard.flow.megabytesPerSecond")}`}
      {remaining !== null && ` · ${t("wizard.flow.secondsLeft", { count: remaining })}`}</p></div>;
}
function FileCard({ id, draft, onReplace }: { id: string; draft: MediaDraft; onReplace: () => void }) {
  const { t } = useTranslation("admin");
  const file = useFile(id);
  if (!file.data) return <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{t("media.loading")}</div>;
  const row = file.data;
  const thumb = row.thumbnailFileId || row.posterFileId;
  return <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
    <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">{thumb ? <img src={`${base}/files/${thumb}/image`} alt="" className="size-full object-cover" /> : <Film className="size-7 text-muted-foreground" />}</div>
    <div className="min-w-0 flex-1"><p className="truncate font-medium">{row.name}</p><p className="text-xs text-muted-foreground">{(Number(row.size) / 1048576).toFixed(1)} {t("wizard.flow.megabytes")} · {row.durationSec ? `${Math.round(row.durationSec / 60)} ${t("wizard.flow.minutes")}` : "—"} · {row.width && row.height ? `${row.width}×${row.height}` : "—"}</p>
      <Badge variant="secondary" className="mt-1">{t(`files.queueStatus.${row.status}`)}</Badge> {draft.qualityBadge && <Badge variant="outline">{draft.qualityBadge}</Badge>}</div>
    <div className="flex flex-col gap-1"><Button type="button" variant="outline" size="sm" onClick={onReplace}>{t("wizard.flow.replace")}</Button>
      {draft.values.type === MediaType.Movie && <Button type="button" variant="ghost" size="sm" onClick={() => draft.form.setValue("fileId", "", { shouldDirty: true })}>{t("wizard.flow.remove")}</Button>}</div>
  </div>;
}
export function VideoStep({ draft }: { draft: MediaDraft }) {
  const { t } = useTranslation("admin");
  const upload = useUploadQueue();
  const [source, setSource] = useState<"upload" | "library" | null>(null);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const attached = useRef(new Set<string>());
  useEffect(() => { for (const item of upload.items) {
    if (!item.fileId || attached.current.has(item.fileId)) continue;
    attached.current.add(item.fileId);
    void filesApi.file(item.fileId).then(draft.chooseVideo);
  } }, [upload.items, draft]);
  const addFiles = (files: FileList) => upload.add(Array.from(files).filter((file) => file.type.startsWith("video/")), null);
  return <section className="space-y-5"><div><h2 id="wizard-step-heading" tabIndex={-1} className="text-xl font-semibold">{t("wizard.flow.video")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("wizard.flow.videoHelp")}</p></div>
    <Card><CardContent className="space-y-5 p-5"><label className="block max-w-xs text-sm font-medium">{t("media.type")}
      <Select<MediaType> value={draft.values.type} onValueChange={(value) => { if (value) draft.form.setValue("type", value, { shouldDirty: true }); }}><SelectTrigger className="mt-2 w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={MediaType.Movie}>{t("media.movie")}</SelectItem><SelectItem value={MediaType.Series}>{t("media.series")}</SelectItem></SelectContent></Select></label>
      <div className="grid gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => { setSource("upload"); input.current?.click(); }} className={`rounded-xl border p-5 text-left transition hover:border-primary focus-visible:outline-2 focus-visible:outline-primary ${source === "upload" ? "border-primary bg-primary/5" : "bg-card"}`}><Upload className="mb-3 size-6 text-primary" /><strong className="block text-sm">{t("wizard.flow.uploadSource")}</strong></button>
        <button type="button" onClick={() => setSource("library")} className={`rounded-xl border p-5 text-left transition hover:border-primary focus-visible:outline-2 focus-visible:outline-primary ${source === "library" ? "border-primary bg-primary/5" : "bg-card"}`}><FolderOpen className="mb-3 size-6 text-primary" /><strong className="block text-sm">{t("wizard.flow.librarySource")}</strong></button>
        <button type="button" onClick={() => setTelegramOpen(true)} className="rounded-xl border bg-card p-5 text-left transition hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"><Send className="mb-3 size-6 text-primary" /><strong className="block text-sm">{t("wizard.flow.telegramSource")}</strong></button>
      </div>
      <input ref={input} type="file" accept="video/*" multiple={draft.values.type === MediaType.Series} className="sr-only" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
      {source === "upload" && <div role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(event) => { if (event.key === "Enter") input.current?.click(); }}
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addFiles(event.dataTransfer.files); }} className="rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-8 text-center text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary">{t("wizard.flow.dropVideo")}</div>}
      {source === "library" && <FilePicker label={t("wizard.flow.librarySource")} kind="video" value={draft.values.type === MediaType.Movie ? draft.values.fileId || null : null} keepOpen={draft.values.type === MediaType.Series} onChange={() => undefined} onSelect={(file) => void draft.chooseVideo(file)} />}
    </CardContent></Card>
    {upload.items.length > 0 && <div className="space-y-2">{upload.items.map((item) => <UploadProgress key={item.id} item={item} upload={upload} />)}</div>}
    {draft.values.type === MediaType.Movie && draft.values.fileId && <FileCard id={draft.values.fileId} draft={draft} onReplace={() => setSource("library")} />}
    {draft.values.type === MediaType.Series && draft.seriesFiles.length > 0 && <Card><CardContent className="space-y-3 p-5"><h3 className="font-semibold">{t("wizard.autofill.episodes")}</h3><SeriesVideoList files={draft.seriesFiles} onChange={draft.setSeriesFiles} /></CardContent></Card>}
    {draft.draftId && draft.detail.data?.type === MediaType.Series && <SeasonManager mediaId={draft.draftId} isPublished={draft.detail.data.isPublished} />}
    {draft.prefill.data?.status === "pending" && <p className="text-sm text-muted-foreground">{t("wizard.flow.processingMetadata")}</p>}
    {draft.blocked.includes("video") && <p role="alert" className="text-sm text-destructive">{t("wizard.flow.needVideo")}</p>}
    <Dialog open={telegramOpen} onOpenChange={setTelegramOpen}><DialogContent style={{ width: "min(calc(100vw - 1rem), 90rem)", maxWidth: "none" }} className="h-[85vh] overflow-hidden p-0" showCloseButton={false}><DialogHeader className="sr-only"><DialogTitle>{t("wizard.flow.telegramSource")}</DialogTitle></DialogHeader>
      <TelegramBrowser onClose={() => setTelegramOpen(false)} onAdded={(ids) => { for (const id of ids) void filesApi.file(id).then((file) => { if (file.mime.startsWith("video/")) void draft.chooseVideo(file); }); setTelegramOpen(false); }} /></DialogContent></Dialog>
  </section>;
}
