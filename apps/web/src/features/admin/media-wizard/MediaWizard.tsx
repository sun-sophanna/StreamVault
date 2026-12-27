import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../../components/admin/PageHeader";
import { Button } from "../../../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { WizardStepper } from "./WizardStepper";
import { WizardActionBar } from "./WizardActionBar";
import { LivePreview } from "./LivePreview";
import { VideoStep } from "./steps/VideoStep";
import { DetailsStep } from "./steps/DetailsStep";
import { ClassificationStep } from "./steps/ClassificationStep";
import { ImagesStep } from "./steps/ImagesStep";
import { PeopleStep } from "./steps/PeopleStep";
import { ReviewStep } from "./steps/ReviewStep";
import { useMediaDraft } from "./useMediaDraft";

export function MediaWizard() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const { t } = useTranslation("admin");
  const draft = useMediaDraft(id === "new" ? null : id ?? null, searchParams.get("fileId"));
  useEffect(() => {
    const intercept = (event: MouseEvent) => {
      if (!draft.form.formState.isDirty && draft.status !== "saving") return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!anchor || !(anchor instanceof HTMLAnchorElement)) return;
      const url = new URL(anchor.href);
      if (url.origin !== window.location.origin || /^\/admin\/media\/(?:new|[^/]+(?:\/edit)?)$/u.test(url.pathname)) return;
      event.preventDefault(); event.stopPropagation(); setPendingHref(`${url.pathname}${url.search}${url.hash}`);
    };
    document.addEventListener("click", intercept, true);
    return () => document.removeEventListener("click", intercept, true);
  }, [draft.form.formState.isDirty, draft.status]);
  useEffect(() => { if (id === "new" && searchParams.get("fileId") && draft.primaryFile.data && !draft.draftId)
    void draft.chooseVideo(draft.primaryFile.data);
  }, [id, searchParams, draft.primaryFile.data, draft.draftId]);
  return <main className="space-y-5 pb-6">
    <Link to="/admin/media" className="text-sm text-primary hover:underline">{t("media.backToList")}</Link>
    <PageHeader title={id === "new" ? t("media.createTitle") : t("media.editTitle")} description={t("wizard.flow.pageHelp")} />
    {draft.detail.isError && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{t("media.loadError")}</div>}
    <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[190px_minmax(0,1fr)] xl:grid-cols-[190px_minmax(0,1fr)_300px]">
      <WizardStepper draft={draft} />
      <div className="min-w-0">{draft.step === 0 ? <VideoStep draft={draft} /> : draft.step === 1 ? <DetailsStep draft={draft} /> : draft.step === 2 ? <ClassificationStep draft={draft} /> : draft.step === 3 ? <ImagesStep draft={draft} /> : draft.step === 4 ? <PeopleStep draft={draft} /> : <ReviewStep draft={draft} />}</div>
      <div className="min-w-0 lg:col-span-2 xl:col-span-1"><LivePreview draft={draft} /></div>
    </div>
    <WizardActionBar draft={draft} />
    <Dialog open={Boolean(pendingHref)} onOpenChange={(open) => { if (!open) setPendingHref(null); }}><DialogContent><DialogHeader><DialogTitle>{t("wizard.flow.unsavedTitle")}</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">{t("wizard.flow.unsavedHelp")}</p><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setPendingHref(null)}>{t("wizard.flow.stay")}</Button>
      <Button type="button" variant="destructive" onClick={() => { if (pendingHref) navigate(pendingHref); }}>{t("wizard.flow.leave")}</Button></div></DialogContent></Dialog>
  </main>;
}
