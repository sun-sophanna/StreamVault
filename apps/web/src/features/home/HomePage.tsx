import { HealthStatus } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { useHealthQuery } from "../health/api/useHealthQuery";

export function HomePage() {
  const { t, i18n } = useTranslation();
  const health = useHealthQuery();
  const isHealthy = health.data?.status === HealthStatus.Healthy;
  const statusKey = health.isPending
    ? "home.checking"
    : isHealthy
      ? "home.healthy"
      : "home.unavailable";

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-16 text-slate-100">
      <div className="mx-auto max-w-3xl">
        <div className="mb-12 flex justify-end gap-2">
          <button
            type="button"
            className="rounded border border-slate-600 px-3 py-1"
            onClick={() => void i18n.changeLanguage("en")}
          >
            {t("home.languageEnglish")}
          </button>
          <button
            type="button"
            className="rounded border border-slate-600 px-3 py-1"
            onClick={() => void i18n.changeLanguage("km")}
          >
            {t("home.languageKhmer")}
          </button>
        </div>
        <h1 className="mb-4 text-5xl font-semibold">{t("home.title")}</h1>
        <p className="mb-8 text-xl text-slate-300">{t("home.description")}</p>
        <p className="text-sm text-slate-400">
          {t("home.status")}:{" "}
          <span className={isHealthy ? "text-emerald-400" : "text-amber-400"}>
            {t(statusKey)}
          </span>
        </p>
      </div>
    </main>
  );
}
