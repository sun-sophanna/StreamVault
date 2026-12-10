import { MediaType } from "@streamvault/shared";
import { CatalogSearchPage } from "./SearchPage";

export function CatalogBrowsePage({ type }: { type: MediaType }) {
  return <CatalogSearchPage fixedType={type} />;
}
