import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export function AdminPage() {
  const { t } = useTranslation("admin");
  return (
    <main className="mx-auto min-h-[75vh] max-w-7xl px-6 py-16 sm:px-8 lg:px-12">
      <p className="text-xs font-bold tracking-[0.24em] text-[#a99aff]">
        {t("eyebrow")}
      </p>
      <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">
        {t("title")}
      </h1>
      <p className="mt-4 text-zinc-400">{t("description")}</p>
      <Link
        to="/admin/library"
        className="mt-8 mr-3 inline-block rounded-full bg-[#6d4aff] px-6 py-3 font-semibold hover:bg-[#8062ff]"
      >
        {t("files.open")}
      </Link>
      <Link
        to="/admin/import"
        className="mt-8 inline-block rounded-full border border-white/15 px-6 py-3 font-semibold hover:bg-white/10"
      >
        {t("import.open")}
      </Link>
      <Link
        to="/admin/media"
        className="mt-8 ml-3 inline-block rounded-full border border-white/15 px-6 py-3 font-semibold hover:bg-white/10"
      >
        {t("media.open")}
      </Link>
      <Link
        to="/admin/settings"
        className="mt-8 ml-3 inline-block rounded-full border border-[var(--sv-border)] px-6 py-3 font-semibold hover:bg-[var(--sv-surface-raised)]"
      >
        {t("settings.title")}
      </Link>
      <div className="mt-12 rounded-2xl border border-white/10 bg-white/5 p-10">
        <h2 className="text-xl font-semibold">{t("emptyTitle")}</h2>
        <p className="mt-3 text-zinc-400">{t("emptyDescription")}</p>
      </div>
    </main>
  );
}
