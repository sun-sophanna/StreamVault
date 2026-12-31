import { Grid2X2, Layers3 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group";

export type AlbumView = "grid" | "stack";

export function AlbumViewSwitcher({ value, onChange }: { value: AlbumView; onChange: (view: AlbumView) => void }) {
  const { t } = useTranslation("albums");
  return <ToggleGroup aria-label={t("animated.view")} value={[value]} variant="outline" size="sm" className="shrink-0 rounded-lg border border-border bg-card p-1">
    <ToggleGroupItem value="grid" aria-label={t("animated.grid")} onClick={() => onChange("grid")} className="gap-1.5 data-pressed:bg-primary data-pressed:text-primary-foreground"><Grid2X2 className="size-4" /><span className="hidden sm:inline">{t("animated.grid")}</span></ToggleGroupItem>
    <ToggleGroupItem value="stack" aria-label={t("animated.stack")} onClick={() => onChange("stack")} className="gap-1.5 data-pressed:bg-primary data-pressed:text-primary-foreground"><Layers3 className="size-4" /><span className="hidden sm:inline">{t("animated.stack")}</span></ToggleGroupItem>
  </ToggleGroup>;
}
