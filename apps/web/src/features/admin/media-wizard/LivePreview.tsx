import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Eye, ChevronDown } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../../../components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import type { MediaDraft } from "./useMediaDraft";
import { api } from "../../../lib/apiClient";
import { apiBaseUrl } from "../../../lib/apiBaseUrl";

const base = apiBaseUrl;
function PreviewBody({ draft }: { draft: MediaDraft }) {
  const { t, i18n } = useTranslation("admin");
  const [tab, setTab] = useState("card");
  const title = i18n.language.startsWith("km") ? draft.values.titleKm || draft.values.titleEn : draft.values.titleEn || draft.values.titleKm;
  const description = i18n.language.startsWith("km") ? draft.values.descriptionKm || draft.values.descriptionEn : draft.values.descriptionEn || draft.values.descriptionKm;
  const poster = draft.values.posterFileId ? `${base}/files/${draft.values.posterFileId}/image` : null;
  const backdrop = draft.values.backdropFileId ? `${base}/files/${draft.values.backdropFileId}/image` : null;
  const gallery = useQuery({ queryKey: ["wizard-images", "media", draft.draftId],
    queryFn: async () => (await api.get<Array<{ id: string; fileId: string; kind: string; thumbnailUrl?: string }>>(`/admin/catalog/media/${draft.draftId}/images`)).data,
    enabled: Boolean(draft.draftId) });
  const genres = draft.detail.data?.genres.filter((genre) => draft.values.genreIds.includes(genre.id)).map((genre) =>
    genre.translations?.find((row) => row.locale === (i18n.language.startsWith("km") ? "km" : "en"))?.name ?? genre.slug) ?? [];
  return <div className="min-w-0 space-y-4">
    <Tabs value={tab} onValueChange={setTab} className="min-w-0"><TabsList data-testid="preview-tabs" className="min-h-0 w-fit max-w-full gap-0.5 overflow-hidden rounded-lg p-0.5" aria-label={t("wizard.flow.previewTitle")}>
      {(["card", "hover", "titlePage"] as const).map((name) => <TabsTrigger key={name} value={name} title={t(`wizard.flow.preview.${name}`)} aria-label={t(`wizard.flow.preview.${name}`)} className="min-h-0 shrink rounded-md px-2 py-1 text-center text-[11px] leading-[1.6]">{t(`wizard.flow.previewTab.${name}`)}</TabsTrigger>)}
    </TabsList></Tabs>
    {tab === "card" ? <div className="mx-auto max-w-48 overflow-hidden rounded-xl border bg-card shadow-md">
      <div className="aspect-[2/3] bg-muted">{poster && <img src={poster} alt="" className="size-full object-cover" />}</div>
      <div className="space-y-1 p-3"><p className="truncate font-semibold">{title || t("wizard.flow.untitled")}</p><p className="text-xs text-muted-foreground">{draft.values.year} {draft.qualityBadge && `· ${draft.qualityBadge}`}</p></div>
    </div> : <div className="overflow-hidden rounded-xl border bg-card shadow-md">
      <div className={`relative bg-muted ${tab === "titlePage" ? "aspect-video" : "h-36"}`}>
        {backdrop && <img src={backdrop} alt="" className="size-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
        <div className="absolute bottom-3 left-3 text-white"><strong className="text-lg">{title || t("wizard.flow.untitled")}</strong><p className="text-xs">{draft.values.year} {draft.qualityBadge && `· ${draft.qualityBadge}`}</p></div>
      </div><div className="space-y-2 p-4"><p className="line-clamp-3 text-sm text-muted-foreground">{description}</p><p className="text-xs text-primary">{genres.join(" · ")}</p>
        {tab === "titlePage" && gallery.data && <div className="flex gap-2 overflow-x-auto pt-2">{gallery.data.filter((image) => image.kind === "screenshot").map((image) => <img key={image.id} src={`${base}${image.thumbnailUrl ?? `/files/${image.fileId}/image`}`} alt="" className="h-14 w-20 shrink-0 rounded object-cover" />)}</div>}</div>
    </div>}
  </div>;
}
export function LivePreview({ draft }: { draft: MediaDraft }) {
  const { t } = useTranslation("admin");
  const [open, setOpen] = useState(false);
  return <>
    <aside className="hidden min-w-0 self-start xl:sticky xl:top-20 xl:block"><div className="min-w-0 rounded-xl border bg-card p-4"><h2 className="mb-4 flex items-center gap-2 font-semibold"><Eye className="size-4 text-primary" />{t("wizard.flow.previewTitle")}</h2><PreviewBody draft={draft} /></div></aside>
    <details data-testid="live-preview-details" className="group hidden min-w-0 rounded-xl border bg-card p-4 md:block xl:hidden"><summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold focus-visible:outline-2 focus-visible:outline-primary"><span className="flex items-center gap-2"><Eye className="size-4 text-primary" />{t("wizard.flow.previewTitle")}</span><ChevronDown className="size-4 transition-transform group-open:rotate-180" /></summary><div className="mt-4 max-w-sm"><PreviewBody draft={draft} /></div></details>
    <Button data-testid="live-preview-open" type="button" variant="outline" className="h-auto min-h-10 w-full min-w-0 whitespace-normal py-2 md:hidden" onClick={() => setOpen(true)}><Eye className="size-4" />{t("wizard.flow.previewTitle")}</Button>
    <Sheet open={open} onOpenChange={setOpen}><SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl p-5"><SheetHeader><SheetTitle>{t("wizard.flow.previewTitle")}</SheetTitle></SheetHeader><PreviewBody draft={draft} /></SheetContent></Sheet>
  </>;
}
