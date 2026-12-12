import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useCatalogCollectionBySlug } from "./api/hooks";
import { catalogLanguage } from "./catalogUtils";
import { PosterGrid, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";
import { CatalogListingPage } from "./CatalogListingPage";

export function GenrePage() {
  const { slug = "" } = useParams();
  return <CatalogListingPage kind="genre" slug={slug} />;
}

export function CollectionPage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation("catalog");
  const collection = useCatalogCollectionBySlug(slug, catalogLanguage(i18n.language));
  return <main className="sv-page sv-browse-page">
    {collection.isPending ? <PosterSkeleton count={12} />
      : collection.isError ? <CatalogError retry={() => void collection.refetch()} />
        : <>
          <header className="sv-page-intro">
            <span className="sv-overline">{t("rows.collection")}</span>
            <h1>{collection.data?.title}</h1>
            <p>{collection.data?.description}</p>
          </header>
          {collection.data?.media.length ? <PosterGrid items={collection.data.media} />
            : <CatalogEmpty title={t("states.noMatches")} />}
        </>}
  </main>;
}
