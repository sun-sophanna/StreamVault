import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAdminDashboard, useSystemHealth } from "./api/workspaceHooks";

export function AdminPage() {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en") ? "en-US" : "km-KH";
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const chartDate = (value?: string) =>
    value
      ? new Intl.DateTimeFormat(locale, {
          month: "short",
          day: "numeric",
        }).format(new Date(`${value}T00:00:00`))
      : "";
  const dashboard = useAdminDashboard();
  const health = useSystemHealth();
  const data = dashboard.data;
  const graph = data?.plays ?? [];
  const max = Math.max(1, ...graph.map((point) => point.count));
  const points = graph
    .map(
      (point, index) =>
        `${(index / Math.max(1, graph.length - 1)) * 100},${42 - (point.count / max) * 36}`,
    )
    .join(" ");
  return (
    <main className="sv-admin-page space-y-6">
      <div>
        <p className="sv-admin-kicker">{t("eyebrow")}</p>
        <h1 className="text-3xl font-semibold">{t("dashboard.title")}</h1>
        <p className="text-muted">{t("dashboard.subtitle")}</p>
      </div>
      {dashboard.isPending ? (
        <p>{t("dashboard.loading")}</p>
      ) : dashboard.isError ? (
        <div role="alert">
          {t("dashboard.error")}{" "}
          <button onClick={() => void dashboard.refetch()}>
            {t("files.retry")}
          </button>
        </div>
      ) : (
        data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {(["titles", "files", "uploads", "plays"] as const).map((key) => (
                <div key={key} className="sv-admin-card">
                  <p className="text-sm text-muted">{t(`dashboard.${key}`)}</p>
                  <p className="mt-2 text-3xl font-semibold">
                    {number(data.totals[key])}
                  </p>
                </div>
              ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
              <section className="sv-admin-card">
                <h2 className="text-lg font-semibold">
                  {t("dashboard.playChart")}
                </h2>
                <svg
                  viewBox="0 0 100 48"
                  preserveAspectRatio="none"
                  className="mt-5 h-48 w-full"
                  role="img"
                  aria-label={t("dashboard.playChart")}
                >
                  <line
                    x1="0"
                    y1="42"
                    x2="100"
                    y2="42"
                    stroke="var(--sv-border)"
                  />
                  <polyline
                    points={points}
                    fill="none"
                    stroke="var(--sv-accent)"
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <div className="flex justify-between text-xs text-muted">
                  <span>{chartDate(graph[0]?.day)}</span>
                  <span>{chartDate(graph.at(-1)?.day)}</span>
                </div>
              </section>
              <section className="sv-admin-card">
                <h2 className="text-lg font-semibold">
                  {t("dashboard.channels")}
                </h2>
                {data.channels.length ? (
                  data.channels.map((channel) => (
                    <div
                      key={channel.id}
                      className="mt-4 flex justify-between gap-3 text-sm"
                    >
                      <span>{channel.title}</span>
                      <span>
                        {number(
                          Math.round(Number(channel.usedBytes) / 1024 / 1024),
                        )}{" "}
                        {t("dashboard.mb")}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="mt-5 text-muted">{t("workspace.empty")}</p>
                )}
              </section>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="sv-admin-card">
                <h2 className="text-lg font-semibold">
                  {t("dashboard.topTitles")}
                </h2>
                {data.topTitles.length ? (
                  <ol className="mt-4 space-y-3">
                    {data.topTitles.map((item, index) => (
                      <li key={item.id} className="flex justify-between gap-3">
                        <Link
                          to={`/admin/media/${item.id}`}
                          className="hover:text-accent"
                        >
                          {index + 1}. {item.title}
                        </Link>
                        <span className="text-muted">{number(item.plays)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-5 text-muted">{t("workspace.empty")}</p>
                )}
              </section>
              <section className="sv-admin-card">
                <h2 className="text-lg font-semibold">
                  {t("dashboard.recentUploads")}
                </h2>
                {data.recentUploads.length ? (
                  <ul className="mt-4 space-y-3">
                    {data.recentUploads.map((item) => (
                      <li
                        key={item.id}
                        className="flex justify-between gap-3 text-sm"
                      >
                        <Link
                          to={`/admin/library?file=${item.id}`}
                          className="truncate hover:text-accent"
                        >
                          {item.name}
                        </Link>
                        <span className="shrink-0 text-muted">
                          {new Intl.DateTimeFormat(locale).format(
                            new Date(item.createdAt),
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-5 text-muted">{t("workspace.empty")}</p>
                )}
              </section>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="sv-admin-card">
                <h2 className="text-lg font-semibold">
                  {t("dashboard.failedJobs")}
                </h2>
                {data.failedJobs.length ? (
                  data.failedJobs.map((item) => (
                    <p key={item.id} className="mt-3 text-sm">
                      {item.name} · {t("system.failed")}
                    </p>
                  ))
                ) : (
                  <p className="mt-5 text-muted">{t("dashboard.noFailures")}</p>
                )}
              </section>
              <section className="sv-admin-card">
                <h2 className="text-lg font-semibold">
                  {t("dashboard.health")}
                </h2>
                {health.data ? (
                  Object.entries(health.data.checks).map(([name, state]) => (
                    <p
                      key={name}
                      className="mt-3 flex justify-between capitalize"
                    >
                      <span>
                        {name === "database"
                          ? t("system.database")
                          : name === "redis"
                            ? t("system.redis")
                            : name === "telegram"
                              ? t("system.telegram")
                              : name}
                      </span>
                      <span
                        className={
                          state === "up" ? "text-emerald-500" : "text-red-500"
                        }
                      >
                        {state === "up"
                          ? t("dashboard.up")
                          : t("dashboard.down")}
                      </span>
                    </p>
                  ))
                ) : (
                  <p className="mt-5 text-red-500">
                    {t("dashboard.unavailable")}
                  </p>
                )}
              </section>
            </div>
          </>
        )
      )}
    </main>
  );
}
