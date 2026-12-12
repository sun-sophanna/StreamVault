import type { MediaType } from "@streamvault/shared";
import { CatalogListingPage } from "./CatalogListingPage";

export function CatalogBrowsePage({ type }: { type: MediaType }) {
  return <CatalogListingPage type={type} />;
}
