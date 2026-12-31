import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function NotFoundPage() {
  const { t } = useTranslation("common");
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-start justify-center px-6">
      <h1 className="text-4xl font-semibold">{t("errors.notFoundTitle")}</h1>
      <p className="mt-4 text-zinc-400">{t("errors.notFoundBody")}</p>
      <Link
        to="/"
        className="mt-8 rounded-full bg-[#6d4aff] px-6 py-3 font-semibold text-white"
      >
        {t("actions.backHome")}
      </Link>
    </main>
  );
}
