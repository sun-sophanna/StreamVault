import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthProvider";
import { useFavorites } from "./api/hooks";
import { catalogLanguage } from "./catalogUtils";
import { PosterGrid, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";

export function MyListPage() {
  const { t, i18n } = useTranslation("catalog");
  const { user, status } = useAuth();
  const favorites = useFavorites(catalogLanguage(i18n.language), user?.id ?? null);
  return (
    <main className="mx-auto min-h-[70vh] max-w-7xl px-5 py-10 sm:px-8 lg:px-12">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#ab9aff]">
        {t("list.eyebrow")}
      </p>
      <h1 className="mt-3 text-4xl font-semibold">{t("list.title")}</h1>
      <p className="mt-2 text-zinc-400">{t("list.description")}</p>
      <div className="mt-9">
        {status === "loading" ? (
          <PosterSkeleton />
        ) : !user ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-8">
            <p className="text-zinc-300">{t("list.signIn")}</p>
            <Link
              to="/login"
              className="mt-5 inline-flex rounded-full bg-[#6d4aff] px-5 py-2.5 font-semibold hover:bg-[#8062ff]"
            >
              {t("list.signInAction")}
            </Link>
          </div>
        ) : favorites.isPending ? (
          <PosterSkeleton />
        ) : favorites.isError ? (
          <CatalogError retry={() => void favorites.refetch()} />
        ) : favorites.data?.length ? (
          <PosterGrid items={favorites.data} />
        ) : (
          <CatalogEmpty
            title={t("list.empty")}
            description={t("list.emptyHelp")}
          />
        )}
      </div>
    </main>
  );
}
