import { useState } from "react";
import type { PlayerPreferences, CaptionPreferences } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { defaultCaptions } from "./usePlayerPreferences";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferences: PlayerPreferences;
  onChange: (value: PlayerPreferences) => void;
  languages: string[];
  hasLocalTrack: boolean;
  localActive: boolean;
  onLocalActiveChange: (active: boolean) => void;
  onUpload: (file: File) => Promise<void>;
  qualities: number[];
  autoQuality: boolean;
  playingHeight: number | null;
  isHls: boolean;
}

export function CaptionSettingsDialog({ open, onOpenChange, preferences, onChange, languages,
  hasLocalTrack, localActive, onLocalActiveChange, onUpload, qualities, autoQuality, playingHeight, isHls }: Props) {
  const { t } = useTranslation("player");
  const [uploadError, setUploadError] = useState(false);
  const captions = preferences.captions;
  const updateCaptions = (change: Partial<CaptionPreferences>) =>
    onChange({ ...preferences, captions: { ...captions, ...change } });
  const language = localActive ? "local" : preferences.subtitleLanguage;
  const selectLanguage = (value: string) => {
    if (value === "local") { onLocalActiveChange(true); return; }
    onLocalActiveChange(false);
    onChange({ ...preferences, subtitleLanguage: value as PlayerPreferences["subtitleLanguage"] });
  };
  const options = (values: Array<[string, string]>) => values.map(([value, label]) =>
    <option key={value} value={value}>{label}</option>);
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent showCloseButton={false} className="sv-caption-settings !max-w-[min(96vw,640px)] max-h-[88vh] overflow-y-auto p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <DialogTitle className="text-xl font-bold">{t("captionSettings.settings")}</DialogTitle>
        <button type="button" onClick={() => onOpenChange(false)} aria-label={t("captionSettings.close")}
          className="rounded-lg p-2 hover:bg-muted/20"><X size={18} /></button>
      </div>
      <div className="sv-caption-settings-grid">
        <label>{t("captionSettings.quality")}
          <select value={preferences.quality} disabled={!isHls || qualities.length < 2}
            onChange={(event) => onChange({ ...preferences, quality: event.target.value as PlayerPreferences["quality"] })}>
            {options([["auto", t("controls.auto")], ...qualities.map((height): [string, string] => [`${height}p`, `${height}p`])])}
          </select>
          <small>{!isHls ? t("captionSettings.directStream") : qualities.length < 2 ? t("captionSettings.qualityUnavailable") :
            playingHeight ? t(autoQuality ? "captionSettings.autoPlaying" : "captionSettings.currentQuality", { level: playingHeight }) : ""}</small>
        </label>
        <label>{t("captionSettings.subtitleLanguage")}
          <select value={language} onChange={(event) => selectLanguage(event.target.value)}>
            {options([["off", t("captionSettings.off")], ...languages.map((locale): [string, string] => [locale, t(`languages.${locale as "km" | "en"}`)])])}
            {hasLocalTrack && <option value="local">{t("captionSettings.local")}</option>}
          </select>
        </label>
      </div>
      <label className="sv-caption-upload">{t("captionSettings.upload")}
        <input type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setUploadError(false);
          void onUpload(file).catch(() => setUploadError(true));
          event.target.value = "";
        }} />
        {uploadError && <small role="alert">{t("captionSettings.invalidFile")}</small>}
      </label>
      <div className="sv-caption-preview-wrap">
        <span>{t("captionSettings.preview")}</span>
        <div className="sv-caption-preview" style={{
          color: captions.textColor === "yellow" ? "#ffe66b" : captions.textColor === "cyan" ? "#8ee9ff" : "#fff",
          background: captions.background === "none" ? "transparent" : `rgba(0,0,0,${captions.background === "solid" ? 1 : captions.backgroundOpacity / 100})`,
          fontFamily: captions.fontFamily === "khmer" ? '"Noto Sans Khmer", sans-serif' : captions.fontFamily === "mono" ? "monospace" : captions.fontFamily === "serif" ? "serif" : "sans-serif",
          fontSize: { S: "0.85rem", M: "1rem", L: "1.2rem", XL: "1.45rem" }[captions.fontSize],
          textShadow: captions.edge === "shadow" ? "0 2px 3px #000" : captions.edge === "outline" ? "-1px -1px #000, 1px -1px #000, -1px 1px #000, 1px 1px #000" : "none",
        }}>{t("captionSettings.previewText")}</div>
      </div>
      <div className="sv-caption-settings-grid">
        <label>{t("captionSettings.fontSize")}<select value={captions.fontSize} onChange={(event) => updateCaptions({ fontSize: event.target.value as CaptionPreferences["fontSize"] })}>
          {options([["S", t("captionSettings.small")], ["M", t("captionSettings.medium")], ["L", t("captionSettings.large")], ["XL", t("captionSettings.extraLarge")]])}</select></label>
        <label>{t("captionSettings.textColor")}<select value={captions.textColor} onChange={(event) => updateCaptions({ textColor: event.target.value as CaptionPreferences["textColor"] })}>
          {options(["white", "yellow", "cyan"].map((value) => [value, t(`captionSettings.${value as "white" | "yellow" | "cyan"}`)]))}</select></label>
        <label>{t("captionSettings.background")}<select value={captions.background} onChange={(event) => updateCaptions({ background: event.target.value as CaptionPreferences["background"] })}>
          {options(["none", "semi", "solid"].map((value) => [value, t(`captionSettings.${value as "none" | "semi" | "solid"}`)]))}</select></label>
        <label>{t("captionSettings.fontFamily")}<select value={captions.fontFamily} onChange={(event) => updateCaptions({ fontFamily: event.target.value as CaptionPreferences["fontFamily"] })}>
          {options(["khmer", "sans", "serif", "mono"].map((value) => [value, t(`captionSettings.${value as "khmer" | "sans" | "serif" | "mono"}`)]))}</select></label>
        <label>{t("captionSettings.edge")}<select value={captions.edge} onChange={(event) => updateCaptions({ edge: event.target.value as CaptionPreferences["edge"] })}>
          {options(["none", "shadow", "outline"].map((value) => [value, t(`captionSettings.${value as "none" | "shadow" | "outline"}`)]))}</select></label>
        <label>{t("captionSettings.backgroundOpacity")} · {captions.backgroundOpacity}%
          <input type="range" min="0" max="100" step="5" value={captions.backgroundOpacity} onChange={(event) => updateCaptions({ backgroundOpacity: Number(event.target.value) })} /></label>
        <label>{t("captionSettings.verticalPosition")} · {captions.verticalPosition}%
          <input type="range" min="0" max="30" step="1" value={captions.verticalPosition} onChange={(event) => updateCaptions({ verticalPosition: Number(event.target.value) })} /></label>
        <label>{t("captionSettings.delay")} · {captions.delaySeconds > 0 ? "+" : ""}{captions.delaySeconds}
          <input type="range" min="-10" max="10" step="1" value={captions.delaySeconds} onChange={(event) => updateCaptions({ delaySeconds: Number(event.target.value) })} /></label>
      </div>
      <button type="button" className="sv-pill justify-self-start" onClick={() => updateCaptions(defaultCaptions)}>{t("captionSettings.reset")}</button>
    </DialogContent>
  </Dialog>;
}
