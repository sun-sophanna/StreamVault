import { Film, Loader2, RotateCw, ServerOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";

export function StartupScreen({ brandName, offline = false, onRetry }: {
  brandName: string;
  offline?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation("common");
  return <main className="grid min-h-dvh place-items-center bg-background px-5 py-10 text-foreground">
    <div className="w-full max-w-sm text-center" role="status" aria-live="polite">
      <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_18px_45px_-20px_var(--primary)]">
        <Film className="size-8" aria-hidden="true" />
      </div>
      <h1 className="mt-5 break-words text-2xl font-bold tracking-tight">{brandName}</h1>
      <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-sm">
        {offline ? <ServerOff className="mx-auto size-7 text-muted-foreground" aria-hidden="true" /> : <Loader2 className="mx-auto size-7 text-primary motion-safe:animate-spin" aria-hidden="true" />}
        <h2 className="mt-4 text-base font-semibold">{t(offline ? "startup.offlineTitle" : "startup.loadingTitle")}</h2>
        <p className="mt-2 text-sm leading-[1.7] text-muted-foreground">{t(offline ? "startup.offlineDescription" : "startup.loadingDescription")}</p>
        {offline && onRetry && <Button type="button" variant="outline" className="mt-5" onClick={onRetry}><RotateCw className="size-4" />{t("startup.retry")}</Button>}
      </div>
    </div>
  </main>;
}
