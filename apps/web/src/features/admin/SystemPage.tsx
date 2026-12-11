import { useTranslation } from "react-i18next";
import { useAdminDashboard, useSystemHealth } from "./api/workspaceHooks";

export function SystemPage() {
  const { t } = useTranslation("admin");
  const health = useSystemHealth();
  const dashboard = useAdminDashboard();
  return (
    <main className="sv-admin-page space-y-5">
      <h1 className="text-3xl font-semibold">{t("system.title")}</h1>
      <section className="sv-admin-card">
        <h2 className="text-lg font-semibold">{t("dashboard.health")}</h2>
        {health.data ? (
          Object.entries(health.data.checks).map(([name, state]) => (
            <div key={name} className="mt-3 flex justify-between capitalize">
              <span>
                {name === "database"
                  ? t("system.database")
                  : name === "redis"
                    ? t("system.redis")
                    : name === "telegram"
                      ? t("system.telegram")
                      : name}
              </span>
              <span>
                {state === "up" ? t("dashboard.up") : t("dashboard.down")}
              </span>
            </div>
          ))
        ) : (
          <p role="alert" className="mt-3 text-red-500">
            {t("dashboard.unavailable")}
          </p>
        )}
      </section>
      <section className="sv-admin-card">
        <h2 className="text-lg font-semibold">{t("dashboard.failedJobs")}</h2>
        {dashboard.data?.failedJobs.length ? (
          dashboard.data.failedJobs.map((item) => (
            <p key={item.id} className="mt-3">
              {item.name} · {t("system.failed")}
            </p>
          ))
        ) : (
          <p className="mt-3 text-muted">{t("dashboard.noFailures")}</p>
        )}
      </section>
    </main>
  );
}
