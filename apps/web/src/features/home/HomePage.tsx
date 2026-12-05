import { HealthStatus, UserRole } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatDate, formatNumber } from "../../lib/formatters";
import { useAuth } from "../auth/AuthProvider";
import { useHealthQuery } from "../health/api/useHealthQuery";

export function HomePage() {
  const { t } = useTranslation("catalog");
  const { t: tCommon, i18n } = useTranslation("common");
  const health = useHealthQuery();
  const { user } = useAuth();
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const isOnline = health.data?.status === HealthStatus.Healthy;
  const canManage =
    user?.role === UserRole.Admin || user?.role === UserRole.Editor;

  return (
    <main>
      <section className="relative isolate overflow-hidden border-b border-white/5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background:
              "radial-gradient(circle at 74% 35%, rgba(109,74,255,.23), transparent 34%), radial-gradient(circle at 16% 88%, rgba(65,42,153,.16), transparent 33%)",
          }}
        />
        <div className="mx-auto grid min-h-[620px] max-w-7xl items-center gap-12 px-6 py-20 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:px-12">
          <div>
            <p className="text-xs font-bold tracking-[0.26em] text-[#ab9aff] uppercase">
              {t("hero.eyebrow")}
            </p>
            <h1 className="mt-6 max-w-3xl text-5xl leading-[1.13] font-semibold tracking-[-0.045em] sm:text-6xl lg:text-7xl">
              {t("hero.title")}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              {t("hero.description")}
            </p>
            <a
              href="#library"
              className="mt-9 inline-flex items-center gap-3 rounded-full bg-[#6d4aff] px-6 py-3.5 font-semibold text-white shadow-[0_12px_35px_rgba(109,74,255,0.3)] transition hover:-translate-y-0.5 hover:bg-[#8062ff]"
            >
              {tCommon("actions.explore")}
              <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="relative mx-auto w-full max-w-[520px] lg:ml-auto">
            <div
              aria-hidden="true"
              className="absolute -inset-8 rounded-[2rem] bg-[#6d4aff]/15 blur-3xl"
            />
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#191723] shadow-2xl shadow-black/50">
              <div className="relative flex aspect-[5/4] flex-col justify-between overflow-hidden p-7 sm:p-9">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(ellipse at 72% 21%, rgba(173,140,255,.42), transparent 32%), linear-gradient(145deg, #292149 1%, #151522 46%, #0e101c 100%)",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute -right-12 top-14 size-72 rotate-12 rounded-[48px] border border-white/10 bg-gradient-to-br from-white/10 to-transparent shadow-2xl"
                />
                <div
                  aria-hidden="true"
                  className="absolute right-16 bottom-8 size-48 -rotate-12 rounded-[36px] border border-white/10 bg-gradient-to-br from-[#6d4aff]/40 to-[#151522]/80 shadow-2xl"
                />
                <span className="relative self-start rounded-full border border-white/15 bg-black/20 px-4 py-2 text-xs font-semibold tracking-wide text-white backdrop-blur-md">
                  {t("hero.featured")}
                </span>
                <div className="relative max-w-xs">
                  <span className="mb-5 grid size-14 place-items-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      className="size-6"
                    >
                      <path d="m8 5 11 7-11 7V5Z" fill="currentColor" />
                    </svg>
                  </span>
                  <h2 className="text-2xl font-semibold text-white">
                    {t("hero.featuredTitle")}
                  </h2>
                  <p className="mt-2 text-sm text-zinc-300">
                    {t("hero.featuredDescription")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="library"
        className="mx-auto max-w-7xl px-6 py-20 sm:px-8 lg:px-12"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {t("library.title")}
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              {t("library.count", {
                formattedCount: formatNumber(0, language),
              })}
              <span className="mx-3 text-zinc-700">•</span>
              {t("library.today", { date: formatDate(new Date(), language) })}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-zinc-400">
            <span
              className={`size-2 rounded-full ${
                isOnline ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {t("library.apiStatus")}:{" "}
            {health.isPending
              ? tCommon("status.checking")
              : isOnline
                ? tCommon("status.online")
                : tCommon("status.offline")}
          </div>
        </div>
        <div className="mt-8 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.03] px-6 py-14 text-center">
          <div className="mb-5 grid size-14 place-items-center rounded-2xl bg-[#6d4aff]/15 text-[#ac9bff]">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="size-7"
            >
              <rect
                x="3"
                y="4"
                width="18"
                height="16"
                rx="3"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path d="m10 9 5 3-5 3V9Z" fill="currentColor" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold">{t("library.emptyTitle")}</h3>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            {t("library.emptyDescription")}
          </p>
          {canManage && (
            <Link
              to="/admin"
              className="mt-6 text-sm font-semibold text-[#b8acff] hover:text-white"
            >
              {tCommon("nav.admin")}
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
