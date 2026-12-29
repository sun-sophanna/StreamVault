import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import type { MediaDraft } from "./useMediaDraft";

export function WizardActionBar({ draft }: { draft: MediaDraft }) {
  const { t, i18n } = useTranslation("admin");
  const status = draft.status === "saved" && draft.savedAt
    ? t("wizard.flow.savedAt", { time: new Intl.DateTimeFormat(i18n.language, { hour: "2-digit", minute: "2-digit" }).format(draft.savedAt) })
    : t(`wizard.flow.saveStatus.${draft.status}`);
  return <div data-testid="wizard-action-bar" className="sticky bottom-0 z-20 -mx-3 border-t bg-background/95 px-3 py-3 shadow-[0_-8px_24px_-18px_rgba(0,0,0,.4)] backdrop-blur sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
    <div className="mx-auto grid max-w-7xl grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <Button type="button" variant="outline" className="h-auto min-h-10 min-w-0 whitespace-normal py-2 text-center leading-snug sm:w-auto" disabled={draft.step === 0} onClick={() => void draft.goToStep(draft.step - 1)}>{t("wizard.previous")}</Button>
      <Button type="button" variant="outline" className="h-auto min-h-10 min-w-0 whitespace-normal py-2 text-center leading-snug sm:w-auto" disabled={draft.step === 5 || !draft.videoCount} onClick={() => void draft.goToStep(draft.step + 1, true)}>{t("wizard.next")}</Button>
      <span role="status" className={`col-span-2 min-w-0 break-words text-xs sm:mr-auto ${draft.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>{status}</span>
      {draft.status === "error" && <Button type="button" variant="outline" className="h-auto min-h-10 min-w-0 whitespace-normal py-2 text-center leading-snug" onClick={() => void draft.saveDraft()}>{t("wizard.flow.retry")}</Button>}
      <Button type="button" variant="outline" className="h-auto min-h-10 min-w-0 whitespace-normal py-2 text-center leading-snug" disabled={!draft.draftId || draft.status === "saving"} onClick={() => void draft.saveDraft()}>{t("media.saveDraft")}</Button>
      <Button type="button" className="h-auto min-h-10 min-w-0 whitespace-normal py-2 text-center leading-snug" disabled={draft.step !== 5 && !draft.checklist.every((item) => item.ok)} onClick={() => void draft.publishNow()}>{t("wizard.flow.publishNow")}</Button>
    </div>
  </div>;
}
