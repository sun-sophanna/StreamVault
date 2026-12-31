import { Check, Circle, CircleAlert, LoaderCircle, LockKeyhole } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Progress } from "../../../components/ui/progress";
import type { MediaDraft } from "./useMediaDraft";
import { stepIssues, wizardSteps } from "./wizardState";

export function WizardStepper({ draft }: { draft: MediaDraft }) {
  const { t } = useTranslation("admin");
  return <nav data-testid="wizard-stepper" aria-label={t("wizard.stepsLabel")} className="min-w-0 rounded-xl border bg-card p-3 lg:sticky lg:top-20 lg:self-start">
    <div className="mb-3 min-w-0 space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t("wizard.flow.stepsTitle")}</p>
      <div className="flex min-w-0 items-start justify-between gap-2 lg:block">
        <p className="min-w-0 text-[11px] font-semibold leading-[1.6] break-words">{t(`wizard.flow.${wizardSteps[draft.step] ?? "video"}`)}</p>
        <span className="shrink-0 text-[11px] text-muted-foreground lg:mt-1 lg:block">{t("wizard.flow.stepCount", { current: draft.step + 1, total: wizardSteps.length })}</span>
      </div>
      <Progress className="h-1.5" value={((draft.step + 1) / wizardSteps.length) * 100} />
    </div>
    <ol className="grid min-w-0 grid-cols-6 gap-1 lg:flex lg:flex-col lg:gap-0.5">
      {wizardSteps.map((name, index) => {
        const locked = index > 0 && draft.videoCount === 0;
        const error = draft.stepErrors.includes(index);
        const complete = index < draft.step && !error && stepIssues(index, draft.values, draft.videoCount).length === 0;
        const Icon = locked ? LockKeyhole : error ? CircleAlert : complete ? Check : index === draft.step ? LoaderCircle : Circle;
        const label = t(`wizard.flow.${name}`);
        return <li key={name} className="min-w-0 lg:w-full"><button type="button" disabled={locked}
          onClick={() => void draft.goToStep(index)} aria-current={index === draft.step ? "step" : undefined}
          aria-label={`${index + 1}. ${label}`} title={label}
          className={`flex min-h-9 w-full min-w-0 items-center justify-center rounded-lg border px-1 py-1.5 text-xs transition focus-visible:outline-2 focus-visible:outline-primary lg:justify-start lg:gap-2 lg:px-2 lg:text-left lg:text-[11px] ${index === draft.step ? "border-primary/25 bg-primary/10 font-semibold text-primary" : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"} disabled:cursor-not-allowed disabled:opacity-45`}>
          <Icon className={`hidden size-4 shrink-0 lg:block ${error ? "text-destructive" : ""}`} aria-hidden="true" />
          <span className="lg:hidden" aria-hidden="true">{complete ? <Check className="size-4" /> : error ? <CircleAlert className="size-4 text-destructive" /> : index + 1}</span>
          <span className="hidden min-w-0 break-words leading-snug lg:block" aria-hidden="true">{label}</span></button></li>;
      })}
    </ol>
  </nav>;
}
