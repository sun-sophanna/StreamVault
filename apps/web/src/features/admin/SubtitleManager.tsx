import { useState } from "react";
import { MediaType, UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { useFile } from "../files/api/hooks";
import { FilePicker } from "./FilePicker";
import {
  useAdminSubtitles,
  useCreateSubtitle,
  useDeleteSubtitle,
  useUpdateSubtitle,
} from "./api/hooks";
import type { Season, Subtitle, SubtitleInput } from "./api/mediaApi";
import { mediaField, mediaPanel, mediaPill, mediaPrimary } from "./mediaStyles";

function SubtitleRow({ subtitle }: { subtitle: Subtitle }) {
  const { t } = useTranslation("admin");
  const file = useFile(subtitle.fileId);
  const update = useUpdateSubtitle();
  const remove = useDeleteSubtitle();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState(subtitle.label);
  const [locale, setLocale] = useState<UserLocale>(subtitle.locale);
  const [fileId, setFileId] = useState(subtitle.fileId);
  const [error, setError] = useState(false);
  const save = async () => {
    if (!label.trim() || !fileId) {
      setError(true);
      return;
    }
    setError(false);
    const value: SubtitleInput = {
      label: label.trim(),
      locale,
      fileId,
      ...(subtitle.episodeId
        ? { episodeId: subtitle.episodeId }
        : { mediaId: subtitle.mediaId! }),
    };
    try {
      await update.mutateAsync({ id: subtitle.id, value });
      setOpen(false);
    } catch {
      setError(true);
    }
  };
  const deleteItem = async () => {
    if (!window.confirm(t("media.deleteSubtitleConfirm"))) return;
    try {
      await remove.mutateAsync(subtitle.id);
    } catch {
      setError(true);
    }
  };
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">
            {subtitle.label}{" "}
            <span className="text-xs text-[#b5a7ff]">
              {subtitle.locale === UserLocale.Khmer
                ? t("media.khmer")
                : t("media.english")}
            </span>
          </p>
          <p className="text-xs text-zinc-400">
            {file.data?.name ?? subtitle.fileId}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={mediaPill}
            onClick={() => setOpen((value) => !value)}
          >
            {t("media.edit")}
          </button>
          <button
            type="button"
            className={`${mediaPill} text-red-300`}
            onClick={() => void deleteItem()}
          >
            {t("media.delete")}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {t("media.actionError")}
        </p>
      )}
      {open && (
        <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
          <FilePicker
            kind="subtitle"
            label={t("media.subtitleFile")}
            value={fileId}
            onChange={(value) => setFileId(value ?? "")}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-zinc-300">
              {t("media.subtitleLabel")}
              <input
                className={`${mediaField} mt-1`}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </label>
            <label className="text-sm text-zinc-300">
              {t("media.language")}
              <select
                className={`${mediaField} mt-1`}
                value={locale}
                onChange={(event) =>
                  setLocale(event.target.value as UserLocale)
                }
              >
                <option value={UserLocale.Khmer}>{t("media.khmer")}</option>
                <option value={UserLocale.English}>{t("media.english")}</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            className={mediaPrimary}
            disabled={update.isPending}
            onClick={() => void save()}
          >
            {t("media.save")}
          </button>
        </div>
      )}
    </div>
  );
}

export function SubtitleManager({
  mediaId,
  type,
  seasons,
}: {
  mediaId: string;
  type: MediaType;
  seasons: Season[];
}) {
  const { t } = useTranslation("admin");
  const subtitles = useAdminSubtitles();
  const create = useCreateSubtitle();
  const episodeIds = seasons.flatMap(
    (season) => season.episodes?.map((episode) => episode.id) ?? [],
  );
  const visible =
    subtitles.data?.filter(
      (subtitle) =>
        subtitle.mediaId === mediaId ||
        (subtitle.episodeId && episodeIds.includes(subtitle.episodeId)),
    ) ?? [];
  const [owner, setOwner] = useState("");
  const [fileId, setFileId] = useState("");
  const [locale, setLocale] = useState<UserLocale>(UserLocale.Khmer);
  const [label, setLabel] = useState("");
  const [error, setError] = useState(false);
  const add = async () => {
    if (!fileId || !label.trim() || (type === MediaType.Series && !owner)) {
      setError(true);
      return;
    }
    setError(false);
    const value: SubtitleInput = {
      fileId,
      locale,
      label: label.trim(),
      ...(type === MediaType.Movie ? { mediaId } : { episodeId: owner }),
    };
    try {
      await create.mutateAsync(value);
      setFileId("");
      setLabel("");
    } catch {
      setError(true);
    }
  };
  return (
    <section className={`${mediaPanel} space-y-5 p-5 sm:p-6`}>
      <div>
        <h2 className="text-xl font-semibold">{t("media.subtitles")}</h2>
        <p className="text-sm text-zinc-400">{t("media.subtitlesHelp")}</p>
      </div>
      {subtitles.isPending ? (
        <p className="text-zinc-400">{t("media.loading")}</p>
      ) : subtitles.isError ? (
        <p className="text-red-300">{t("media.loadError")}</p>
      ) : visible.length === 0 ? (
        <p className="text-zinc-400">{t("media.noSubtitles")}</p>
      ) : (
        <div className="space-y-3">
          {visible.map((subtitle) => (
            <SubtitleRow key={subtitle.id} subtitle={subtitle} />
          ))}
        </div>
      )}
      <div className="space-y-4 border-t border-white/10 pt-5">
        <h3 className="font-semibold">{t("media.addSubtitle")}</h3>
        {type === MediaType.Series && (
          <label className="block text-sm text-zinc-300">
            {t("media.episode")}
            <select
              className={`${mediaField} mt-1`}
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
            >
              <option value="">{t("media.chooseEpisode")}</option>
              {seasons.flatMap((season) =>
                (season.episodes ?? []).map((episode) => (
                  <option key={episode.id} value={episode.id}>
                    {t("media.seasonEpisode", {
                      season: season.number,
                      episode: episode.number,
                    })}
                  </option>
                )),
              )}
            </select>
          </label>
        )}
        <FilePicker
          kind="subtitle"
          label={t("media.subtitleFile")}
          value={fileId || null}
          onChange={(value) => setFileId(value ?? "")}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-zinc-300">
            {t("media.subtitleLabel")}
            <input
              className={`${mediaField} mt-1`}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </label>
          <label className="text-sm text-zinc-300">
            {t("media.language")}
            <select
              className={`${mediaField} mt-1`}
              value={locale}
              onChange={(event) => setLocale(event.target.value as UserLocale)}
            >
              <option value={UserLocale.Khmer}>{t("media.khmer")}</option>
              <option value={UserLocale.English}>{t("media.english")}</option>
            </select>
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {t("media.actionError")}
          </p>
        )}
        <button
          type="button"
          className={mediaPrimary}
          disabled={create.isPending}
          onClick={() => void add()}
        >
          {t("media.addSubtitle")}
        </button>
      </div>
    </section>
  );
}
