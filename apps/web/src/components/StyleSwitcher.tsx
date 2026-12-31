import { useTranslation } from "react-i18next";
import { useLayoutStyle } from "../features/settings/LayoutStyleProvider";

export function StyleSwitcher() {
  const { t } = useTranslation("common");
  const { style, setStyle } = useLayoutStyle();
  return (
    <div className="sv-pop-style-switch" role="group" aria-label={t("style.label")}>
      {(["classic", "pop"] as const).map((value) => (
        <button key={value} type="button" aria-pressed={style === value} onClick={() => setStyle(value)}>
          {t(`style.${value}`)}
        </button>
      ))}
    </div>
  );
}
