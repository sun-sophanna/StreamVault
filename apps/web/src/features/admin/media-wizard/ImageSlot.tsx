import { useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ImagePlus, Crop, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { FilePicker } from "../FilePicker";
import { uploadImage, validateImage } from "./imageUpload";
import { apiBaseUrl } from "../../../lib/apiBaseUrl";

const base = apiBaseUrl;
export type ImageSlotKind = "poster" | "backdrop" | "logo";

async function cropFile(source: string, area: Area, kind: ImageSlotKind): Promise<File> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = area.width;
  canvas.height = area.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
  const mime = kind === "logo" ? "image/png" : "image/webp";
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("crop")), mime, 0.9));
  return new File([blob], `${kind}-${Date.now()}.${kind === "logo" ? "png" : "webp"}`, { type: mime });
}

export function ImageSlot({ kind, value, onChange, videoFrameId }: {
  kind: ImageSlotKind;
  value: string | null;
  onChange: (id: string | null) => void;
  videoFrameId?: string | null;
}) {
  const { t } = useTranslation("admin");
  const input = useRef<HTMLInputElement>(null);
  const [filePicker, setFilePicker] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const aspect = kind === "poster" ? 2 / 3 : kind === "backdrop" ? 16 / 9 : 1;
  const source = value ? `${base}/files/${value}/image` : null;
  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    const issue = validateImage(file);
    if (kind === "logo" && file.type !== "image/png") { setError(t("wizard.images.pngOnly")); return; }
    if (issue) { setError(t(`wizard.images.invalid.${issue}`)); return; }
    setError(""); setBusy(true);
    try { onChange(await uploadImage(file, new AbortController().signal, () => undefined)); }
    catch { setError(t("wizard.images.uploadFailed")); }
    finally { setBusy(false); }
  };
  const actionClass = "h-auto min-h-9 w-full min-w-0 max-w-full whitespace-normal break-words px-3 py-2 text-center leading-snug";
  return <div className="min-w-0 space-y-2">
    <div className="min-w-0"><h3 className="font-semibold">{t(`wizard.images.${kind}`)}</h3><p className="text-xs leading-relaxed text-muted-foreground">{t(`wizard.images.size.${kind}`)}</p></div>
    <div className="min-w-0 rounded-xl border bg-card p-3">
      <div className="relative flex max-h-64 items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/35" style={{ aspectRatio: String(aspect) }}
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void chooseFile(event.dataTransfer.files[0]); }}>
        {source ? <img src={source} alt={t(`wizard.images.${kind}`)} className="size-full object-contain" /> : <div className="flex flex-col items-center gap-2 p-4 text-center text-sm text-muted-foreground"><ImagePlus className="size-6" /><span>{t("wizard.images.drop")}</span></div>}
      </div>
      {busy && <p role="status" className="mt-2 text-sm">{t("wizard.images.processing")}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      <div className="mt-3 grid min-w-0 gap-2">
        <Button type="button" size="sm" variant="outline" className={actionClass} disabled={busy} onClick={() => input.current?.click()}>{source ? t("wizard.images.replace") : t("wizard.images.upload")}</Button>
        <Button type="button" size="sm" variant="outline" className={actionClass} onClick={() => setFilePicker((old) => !old)}>{t("wizard.images.library")}</Button>
        {videoFrameId && <Button type="button" size="sm" variant="outline" className={actionClass} onClick={() => onChange(videoFrameId)}>{t("wizard.images.pickFrame")}</Button>}
        {source && <><Button type="button" size="sm" variant="outline" className={actionClass} onClick={() => setCropOpen(true)}><Crop className="size-4" />{t("wizard.images.crop")}</Button><Button type="button" size="sm" variant="ghost" className={actionClass} onClick={() => onChange(null)}><Trash2 className="size-4" />{t("wizard.images.remove")}</Button></>}
      </div>
      {filePicker && <div className="mt-3"><FilePicker label={t("wizard.images.library")} kind="image" value={null} onChange={(id) => { onChange(id); setFilePicker(false); }} /></div>}
      <input ref={input} type="file" accept={kind === "logo" ? "image/png" : "image/jpeg,image/png,image/webp"} className="sr-only" onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ""; }} />
    </div>
    <Dialog open={cropOpen} onOpenChange={setCropOpen}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>{t("wizard.images.crop")}</DialogTitle><DialogDescription>{t("wizard.images.cropHelp")}</DialogDescription></DialogHeader>
      {source && <div className="relative h-80 overflow-hidden rounded-lg bg-black"><Cropper image={source} crop={crop} zoom={zoom} aspect={aspect} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, pixels) => setArea(pixels)} /></div>}
      <label className="flex items-center gap-3 text-sm">{t("wizard.images.zoom")}<input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="w-full accent-primary" /></label>
      <DialogFooter><Button type="button" disabled={!source || !area || busy} onClick={() => { if (!source || !area) return; setBusy(true); void cropFile(source, area, kind).then((file) => uploadImage(file, new AbortController().signal, () => undefined)).then((id) => { onChange(id); setCropOpen(false); }).catch(() => setError(t("wizard.images.cropFailed"))).finally(() => setBusy(false)); }}>{t("wizard.images.applyCrop")}</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>;
}
