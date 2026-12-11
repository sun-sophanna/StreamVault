import { useEffect, useState } from "react";
import { UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { useFile } from "../files/api/hooks";
import { FilePicker } from "./FilePicker";
import { WizardGallery } from "./WizardRichSections";
import {
  useAdminEpisode,
  useAdminEpisodes,
  useAdminSeasons,
  useCreateEpisode,
  useCreateSeason,
  useDeleteEpisode,
  useDeleteSeason,
  useSetEpisodeTranslation,
  useUpdateEpisode,
  useUpdateSeason,
} from "./api/hooks";
import type { Episode, Season } from "./api/mediaApi";
import { mediaField, mediaPanel, mediaPill, mediaPrimary } from "./mediaStyles";

function EpisodeRow({
  episode,
  siblings,
  index,
  isPublished,
}: {
  episode: Episode;
  siblings: Episode[];
  index: number;
  isPublished: boolean;
}) {
  const { t } = useTranslation("admin");
  const [open, setOpen] = useState(false);
  const [fileId, setFileId] = useState(episode.fileId);
  const [duration, setDuration] = useState(
    episode.durationSec === null ? "" : String(episode.durationSec),
  );
  const [titleEn, setTitleEn] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [titleKm, setTitleKm] = useState("");
  const [descriptionKm, setDescriptionKm] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const detail = useAdminEpisode(open ? episode.id : null);
  const file = useFile(episode.fileId);
  const update = useUpdateEpisode();
  const remove = useDeleteEpisode();
  const setTranslation = useSetEpisodeTranslation();
  useEffect(() => {
    if (!detail.data) return;
    const rows = detail.data.translations ?? [];
    setTitleEn(
      rows.find((row) => row.locale === UserLocale.English)?.title ?? "",
    );
    setDescriptionEn(
      rows.find((row) => row.locale === UserLocale.English)?.description ?? "",
    );
    setTitleKm(
      rows.find((row) => row.locale === UserLocale.Khmer)?.title ?? "",
    );
    setDescriptionKm(
      rows.find((row) => row.locale === UserLocale.Khmer)?.description ?? "",
    );
    setFileId(detail.data.fileId);
    setDuration(
      detail.data.durationSec === null ? "" : String(detail.data.durationSec),
    );
  }, [detail.data]);
  const save = async () => {
    setError(false);
    if (
      !fileId ||
      (duration && (!/^\d+$/.test(duration) || Number(duration) < 0))
    ) {
      setError(true);
      return;
    }
    setBusy(true);
    try {
      await update.mutateAsync({
        id: episode.id,
        value: { fileId, durationSec: duration ? Number(duration) : null },
      });
      if (titleEn.trim())
        await setTranslation.mutateAsync({
          episodeId: episode.id,
          locale: UserLocale.English,
          title: titleEn.trim(),
          description: descriptionEn.trim(),
        });
      if (titleKm.trim())
        await setTranslation.mutateAsync({
          episodeId: episode.id,
          locale: UserLocale.Khmer,
          title: titleKm.trim(),
          description: descriptionKm.trim(),
        });
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const swap = async (other: Episode | undefined) => {
    if (!other) return;
    setError(false);
    setBusy(true);
    const temporary = Math.max(...siblings.map((item) => item.number)) + 1;
    try {
      await update.mutateAsync({
        id: episode.id,
        value: { number: temporary },
      });
      await update.mutateAsync({
        id: other.id,
        value: { number: episode.number },
      });
      await update.mutateAsync({
        id: episode.id,
        value: { number: other.number },
      });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const reorder = (direction: -1 | 1) => swap(siblings[index + direction]);
  const deleteEpisode = async () => {
    if (!window.confirm(t("media.deleteEpisodeConfirm"))) return;
    try {
      await remove.mutateAsync(episode.id);
    } catch {
      setError(true);
    }
  };
  return (
    <div
      className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
      draggable
      onDragStart={(event) =>
        event.dataTransfer.setData(
          "application/x-streamvault-episode",
          episode.id,
        )
      }
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const source = siblings.find(
          (item) =>
            item.id ===
            event.dataTransfer.getData("application/x-streamvault-episode"),
        );
        if (source) void swap(source);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">
            {t("media.episodeNumber", { number: episode.number })}
          </p>
          <p className="text-xs text-zinc-400">
            {file.data?.name ?? episode.fileId}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={mediaPill}
            disabled={index === 0 || busy}
            onClick={() => void reorder(-1)}
            aria-label={t("media.moveUp")}
          >
            ↑
          </button>
          <button
            type="button"
            className={mediaPill}
            disabled={index === siblings.length - 1 || busy}
            onClick={() => void reorder(1)}
            aria-label={t("media.moveDown")}
          >
            ↓
          </button>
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
            disabled={isPublished}
            onClick={() => void deleteEpisode()}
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
        <div className="mt-5 space-y-4 border-t border-white/10 pt-5">
          <WizardGallery
            id={episode.id}
            owner="episodes"
            onCover={() => undefined}
          />
          <FilePicker
            label={t("media.episodeFile")}
            kind="video"
            value={fileId || null}
            onChange={(value) => setFileId(value ?? "")}
          />
          <label className="block text-sm text-zinc-300">
            {t("media.durationSec")}
            <input
              className={`${mediaField} mt-1`}
              inputMode="numeric"
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
            />
          </label>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-[#b5a7ff]">
                {t("media.english")}
              </h4>
              <input
                className={mediaField}
                value={titleEn}
                onChange={(event) => setTitleEn(event.target.value)}
                placeholder={t("media.titleField")}
                aria-label={t("media.englishTitle")}
              />
              <textarea
                className={mediaField}
                rows={3}
                value={descriptionEn}
                onChange={(event) => setDescriptionEn(event.target.value)}
                placeholder={t("media.descriptionField")}
                aria-label={t("media.englishDescription")}
              />
            </div>
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-[#b5a7ff]">
                {t("media.khmer")}
              </h4>
              <input
                className={mediaField}
                value={titleKm}
                onChange={(event) => setTitleKm(event.target.value)}
                placeholder={t("media.titleField")}
                aria-label={t("media.khmerTitle")}
              />
              <textarea
                className={mediaField}
                rows={3}
                value={descriptionKm}
                onChange={(event) => setDescriptionKm(event.target.value)}
                placeholder={t("media.descriptionField")}
                aria-label={t("media.khmerDescription")}
              />
            </div>
          </div>
          <button
            type="button"
            className={mediaPrimary}
            disabled={busy}
            onClick={() => void save()}
          >
            {t("media.saveEpisode")}
          </button>
        </div>
      )}
    </div>
  );
}

function SeasonRow({
  season,
  siblings,
  index,
  isPublished,
}: {
  season: Season;
  siblings: Season[];
  index: number;
  isPublished: boolean;
}) {
  const { t } = useTranslation("admin");
  const episodes = useAdminEpisodes(season.id);
  const create = useCreateEpisode();
  const updateSeason = useUpdateSeason();
  const remove = useDeleteSeason();
  const [fileId, setFileId] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const addEpisode = async () => {
    if (!fileId) {
      setError(true);
      return;
    }
    setError(false);
    setBusy(true);
    try {
      await create.mutateAsync({
        seasonId: season.id,
        value: {
          number:
            Math.max(0, ...(episodes.data ?? []).map((item) => item.number)) +
            1,
          fileId,
        },
      });
      setFileId("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const swap = async (other: Season | undefined) => {
    if (!other) return;
    setError(false);
    setBusy(true);
    const temporary = Math.max(...siblings.map((item) => item.number)) + 1;
    try {
      await updateSeason.mutateAsync({ id: season.id, number: temporary });
      await updateSeason.mutateAsync({ id: other.id, number: season.number });
      await updateSeason.mutateAsync({ id: season.id, number: other.number });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const reorder = (direction: -1 | 1) => swap(siblings[index + direction]);
  const deleteSeason = async () => {
    if (!window.confirm(t("media.deleteSeasonConfirm"))) return;
    try {
      await remove.mutateAsync(season.id);
    } catch {
      setError(true);
    }
  };
  return (
    <section
      className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      draggable
      onDragStart={(event) =>
        event.dataTransfer.setData(
          "application/x-streamvault-season",
          season.id,
        )
      }
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const source = siblings.find(
          (item) =>
            item.id ===
            event.dataTransfer.getData("application/x-streamvault-season"),
        );
        if (source) void swap(source);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">
          {t("media.seasonNumber", { number: season.number })}
        </h3>
        <div className="flex gap-2">
          <button
            type="button"
            className={mediaPill}
            disabled={index === 0 || busy}
            onClick={() => void reorder(-1)}
            aria-label={t("media.moveUp")}
          >
            ↑
          </button>
          <button
            type="button"
            className={mediaPill}
            disabled={index === siblings.length - 1 || busy}
            onClick={() => void reorder(1)}
            aria-label={t("media.moveDown")}
          >
            ↓
          </button>
          <button
            type="button"
            className={`${mediaPill} text-red-300`}
            disabled={isPublished}
            onClick={() => void deleteSeason()}
          >
            {t("media.delete")}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {t("media.actionError")}
        </p>
      )}
      {episodes.isPending ? (
        <p className="text-zinc-400">{t("media.loading")}</p>
      ) : episodes.isError ? (
        <p className="text-red-300">{t("media.loadError")}</p>
      ) : episodes.data.length === 0 ? (
        <p className="text-sm text-zinc-400">{t("media.noEpisodes")}</p>
      ) : (
        <div className="space-y-3">
          {episodes.data.map((episode, episodeIndex) => (
            <EpisodeRow
              key={episode.id}
              episode={episode}
              siblings={episodes.data}
              index={episodeIndex}
              isPublished={isPublished}
            />
          ))}
        </div>
      )}
      <div className="space-y-3 border-t border-white/10 pt-4">
        <h4 className="font-semibold">{t("media.addEpisode")}</h4>
        <FilePicker
          label={t("media.episodeFile")}
          kind="video"
          value={fileId || null}
          onChange={(value) => setFileId(value ?? "")}
        />
        <button
          type="button"
          className={mediaPill}
          onClick={() => void addEpisode()}
          disabled={busy || isPublished}
        >
          {t("media.addEpisode")}
        </button>
      </div>
    </section>
  );
}

export function SeasonManager({
  mediaId,
  isPublished,
}: {
  mediaId: string;
  isPublished: boolean;
}) {
  const { t } = useTranslation("admin");
  const seasons = useAdminSeasons(mediaId);
  const create = useCreateSeason();
  const [error, setError] = useState(false);
  const addSeason = async () => {
    setError(false);
    try {
      await create.mutateAsync({
        mediaId,
        number:
          Math.max(0, ...(seasons.data ?? []).map((season) => season.number)) +
          1,
      });
    } catch {
      setError(true);
    }
  };
  return (
    <section className={`${mediaPanel} space-y-5 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("media.seasons")}</h2>
          <p className="text-sm text-zinc-400">{t("media.seasonsHelp")}</p>
        </div>
        <button
          type="button"
          className={mediaPrimary}
          onClick={() => void addSeason()}
          disabled={create.isPending || isPublished}
        >
          {t("media.addSeason")}
        </button>
      </div>
      {isPublished && (
        <p className="text-sm text-amber-300">
          {t("media.unpublishToStructure")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-300">
          {t("media.actionError")}
        </p>
      )}
      {seasons.isPending ? (
        <p className="text-zinc-400">{t("media.loading")}</p>
      ) : seasons.isError ? (
        <p className="text-red-300">{t("media.loadError")}</p>
      ) : seasons.data.length === 0 ? (
        <p className="text-zinc-400">{t("media.noSeasons")}</p>
      ) : (
        <div className="space-y-4">
          {seasons.data.map((season, index) => (
            <SeasonRow
              key={season.id}
              season={season}
              siblings={seasons.data}
              index={index}
              isPublished={isPublished}
            />
          ))}
        </div>
      )}
    </section>
  );
}
