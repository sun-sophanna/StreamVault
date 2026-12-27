import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MediaImageKind } from "@streamvault/shared";
import { Controller } from "react-hook-form";
import { Check, CircleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { DateTimePicker } from "../../../../components/ui/date-picker";
import { api } from "../../../../lib/apiClient";
import type { MediaDraft } from "../useMediaDraft";

export function ReviewStep({ draft }: { draft: MediaDraft }) {
  const { t } = useTranslation("admin");
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const gallery = useQuery({ queryKey: ["wizard-images", "media", draft.draftId], queryFn: async () => (await api.get<Array<{ fileId: string; kind: MediaImageKind }>>(`/admin/catalog/media/${draft.draftId}/images`)).data, enabled: !!draft.draftId });
  const galleryFiles = (gallery.data ?? []).filter((row) => row.kind === MediaImageKind.Video || row.kind === MediaImageKind.Screenshot).map((row) => row.fileId);
  const albumFiles = new Set(galleryFiles);
  if (galleryFiles.length < 3) { if (draft.values.backdropFileId) albumFiles.add(draft.values.backdropFileId); if (draft.values.posterFileId) albumFiles.add(draft.values.posterFileId); }
  const albumCount = albumFiles.size + Number(Boolean(draft.detail.data?.trailerFileId || draft.detail.data?.trailerUrl));
  const scheduleValid = Boolean(draft.values.publishAt && new Date(draft.values.publishAt) > new Date());
  return <section className="space-y-5"><div><h2 id="wizard-step-heading" tabIndex={-1} className="text-xl font-semibold">{t("wizard.flow.review")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("wizard.flow.reviewHelp")}</p></div>
    <Card><CardContent className="space-y-4 p-5"><h3 className="font-semibold">{t("wizard.checklist")}</h3>
      {draft.checklist.map((item) => <button type="button" key={item.key} onClick={() => void draft.goToStep(item.step)} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
        {item.ok ? <Check className="size-4 text-emerald-600" /> : <CircleAlert className="size-4 text-amber-600" />}<span className="flex-1">{t(`wizard.flow.checklist.${item.key}`)}</span><span className="text-xs text-primary">{t("wizard.flow.editStep")}</span></button>)}
    </CardContent></Card>
    {gallery.data && albumCount < 3 && <button type="button" onClick={() => void draft.goToStep(3)} className="flex w-full items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-left text-sm leading-[1.6] text-amber-800 dark:text-amber-200"><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>{t("wizard.flow.sparseAlbum", { count: albumCount })}</span></button>}
    <Card><CardContent className="space-y-3 p-5"><h3 className="font-semibold">{t("wizard.flow.summary")}</h3><p className="text-sm">{draft.values.titleEn || t("wizard.flow.untitled")} · {draft.values.year || "—"} · {draft.qualityBadge || "—"}</p>
      <p className="text-xs text-muted-foreground">{draft.values.descriptionEn}</p></CardContent></Card>
    <Card><CardContent className="space-y-4 p-5"><div className="flex flex-wrap gap-2"><Button type="button" variant={mode === "now" ? "default" : "outline"} onClick={() => setMode("now")}>{t("wizard.flow.publishNow")}</Button>
      <Button type="button" variant={mode === "schedule" ? "default" : "outline"} onClick={() => setMode("schedule")}>{t("wizard.schedule")}</Button></div>
      {mode === "schedule" && <Controller name="publishAt" control={draft.form.control} render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} label={t("wizard.scheduleAt")} />} />}
      {mode === "schedule" && draft.values.publishAt && !scheduleValid && <p role="alert" className="text-sm text-destructive">{t("wizard.flow.futureDate")}</p>}
      <div className="flex flex-wrap gap-2"><Button type="button" onClick={() => void (mode === "now" ? draft.publishNow() : draft.schedule())} disabled={!draft.checklist.every((item) => item.ok) || (mode === "schedule" && !scheduleValid)}>{mode === "now" ? t("wizard.flow.publishNow") : t("wizard.schedule")}</Button>
        <Button type="button" variant="outline" onClick={() => void draft.saveDraft()}>{t("media.saveDraft")}</Button>
        {draft.detail.data?.isPublished && <Button type="button" variant="outline" onClick={() => void draft.unpublish()}>{t("media.unpublish")}</Button>}</div>
    </CardContent></Card>
  </section>;
}
