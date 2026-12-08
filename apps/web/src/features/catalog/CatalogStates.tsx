import { useTranslation } from "react-i18next";

export function CatalogError({ retry }: { retry: () => void }) {
  const { t } = useTranslation("catalog");
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-400/20 bg-red-400/5 px-6 py-12 text-center"
    >
      <p className="font-semibold text-red-200">{t("states.error")}</p>
      <button
        type="button"
        onClick={retry}
        className="mt-4 rounded-full border border-white/15 px-5 py-2 text-sm font-semibold hover:bg-white/10"
      >
        {t("states.retry")}
      </button>
    </div>
  );
}

export function CatalogEmpty({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-14 text-center">
      <div
        aria-hidden="true"
        className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-[#6d4aff]/15 text-2xl text-[#b8a7ff]"
      >
        ✦
      </div>
      <h2 className="text-xl font-semibold">{title}</h2>
      {description && (
        <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-400">
          {description}
        </p>
      )}
    </div>
  );
}
