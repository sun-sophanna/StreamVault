import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MediaImageKind } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { api } from "../../../../lib/apiClient";
import { ImageSlot } from "../ImageSlot";
import { GalleryEditor } from "../GalleryEditor";
import { SubtitleManager } from "../../SubtitleManager";
import type { MediaDraft } from "../useMediaDraft";

export function ImagesStep({ draft }: { draft: MediaDraft }) {
  const { t } = useTranslation("admin");
  const client = useQueryClient();
  const images = useQuery({ queryKey: ["wizard-images", "media", draft.draftId], queryFn: async () => (await api.get<Array<{ id: string; fileId: string; kind: MediaImageKind }>>(`/admin/catalog/media/${draft.draftId}/images`)).data, enabled: !!draft.draftId });
  const logo = images.data?.find((row) => row.kind === MediaImageKind.Logo);
  const changeLogo = async (id: string | null) => {
    if (!draft.draftId) return;
    if (logo) await api.delete(`/admin/catalog/images/${logo.id}`);
    if (id) await api.post(`/admin/catalog/media/${draft.draftId}/images`, { fileId: id, kind: MediaImageKind.Logo });
    await client.invalidateQueries({ queryKey: ["wizard-images", "media", draft.draftId] });
  };
  return <section data-testid="images-step" className="min-w-0 space-y-5">
    <div><h2 id="wizard-step-heading" tabIndex={-1} className="text-xl font-semibold">{t("wizard.flow.images")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("wizard.flow.imagesHelp")}</p></div>
    <div className="space-y-3"><div><h3 className="text-lg font-semibold">{t("wizard.images.main")}</h3><p className="text-sm text-muted-foreground">{t("wizard.images.mainHelp")}</p></div>
      <div className="grid min-w-0 gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}><ImageSlot kind="poster" value={draft.values.posterFileId || null} onChange={(id) => draft.form.setValue("posterFileId", id ?? "", { shouldDirty: true })} videoFrameId={draft.primaryFile.data?.posterFileId} /><ImageSlot kind="backdrop" value={draft.values.backdropFileId || null} onChange={(id) => draft.form.setValue("backdropFileId", id ?? "", { shouldDirty: true })} videoFrameId={draft.primaryFile.data?.posterFileId} /><ImageSlot kind="logo" value={logo?.fileId ?? null} onChange={(id) => void changeLogo(id)} /></div>
      {draft.blocked.includes("poster") && <p role="alert" className="text-sm text-destructive">{t("wizard.flow.errors.poster")}</p>}
    </div>
    <GalleryEditor id={draft.draftId} videoFileId={draft.primaryFile.data?.id ?? null} onPoster={(id) => draft.form.setValue("posterFileId", id, { shouldDirty: true })} onBackdrop={(id) => draft.form.setValue("backdropFileId", id, { shouldDirty: true })} />
    {(draft.tmdbImages.posterUrl || draft.tmdbImages.backdropUrl) && <div className="rounded-xl border bg-card p-4"><h3 className="font-semibold">{t("wizard.autofill.tmdbImages")}</h3><div className="mt-3 flex gap-3">{draft.tmdbImages.posterUrl && <img src={draft.tmdbImages.posterUrl} alt={t("media.poster")} className="h-28 w-20 rounded-lg object-cover" />}{draft.tmdbImages.backdropUrl && <img src={draft.tmdbImages.backdropUrl} alt={t("media.backdrop")} className="h-28 w-48 rounded-lg object-cover" />}</div></div>}
    {draft.draftId && <SubtitleManager mediaId={draft.draftId} type={draft.values.type} seasons={draft.detail.data?.seasons ?? []} />}
  </section>;
}
