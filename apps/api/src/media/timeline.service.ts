import { BadRequestException, Inject, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { FileStatus, MediaType, UserLocale } from "@streamvault/shared";
import IORedis from "ioredis";
import { DataSource, In } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { SettingsService } from "../settings/settings.service";
import { Collection, CollectionTranslation, Genre, GenreTranslation, Media, MediaImage, MediaImageTranslation, MediaTranslation } from "./media.entities";
import { selectTimelineAlbum } from "./timeline-album";

export interface TimelineFilter {
  cursor?: string;
  limit: number;
  type?: MediaType;
  genreId?: string;
  subgenreId?: string;
  collectionId?: string;
  lang: UserLocale;
  latest?: boolean;
}
type Position = { pinned: number; at: string; id: string };
type TimelineRow = Media & { pinned: number };
type PageRow = { id: string; pinned: number; at: Date };

export function timelineCursor(position: Position): string {
  return Buffer.from(JSON.stringify(position)).toString("base64url");
}
export function parseTimelineCursor(value: string): Position {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Position;
    if ((parsed.pinned !== 0 && parsed.pinned !== 1) || !Number.isFinite(Date.parse(parsed.at)) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parsed.id)) throw new Error();
    return parsed;
  } catch { throw new BadRequestException("Invalid timeline cursor"); }
}

@Injectable()
export class TimelineService implements OnModuleInit, OnModuleDestroy {
  private readonly redis: IORedis;
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.redis = new IORedis(config.getOrThrow<string>("REDIS_URL"), { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false });
    this.redis.on("error", () => undefined);
    this.secret = config.getOrThrow<string>("JWT_ACCESS_SECRET");
  }
  private readonly secret: string;
  async onModuleInit(): Promise<void> { await this.redis.connect().catch(() => undefined); }
  async onModuleDestroy(): Promise<void> { this.redis.disconnect(); }
  private async cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    try { const value = await this.redis.get(key); if (value) return JSON.parse(value) as T; } catch { /* cache is optional */ }
    const value = await load();
    try { await this.redis.set(key, JSON.stringify(value), "EX", ttl); } catch { /* cache is optional */ }
    return value;
  }
  private pick<T extends { locale: UserLocale }>(rows: T[], lang: UserLocale): T | undefined {
    return rows.find((row) => row.locale === lang) ?? rows.find((row) => row.locale === UserLocale.English) ?? rows[0];
  }
  async page(filter: TimelineFilter) {
    const config = (await this.settings.publicConfig()).groups.feed;
    if (!config.enabled) return { items: [], nextCursor: null };
    const key = `catalog:timeline:${JSON.stringify({ ...filter, pins: config.pinnedMediaIds })}`;
    const load = async () => {
      const cursor = filter.cursor ? parseTimelineCursor(filter.cursor) : null;
      const pinIds = filter.latest ? [] : config.pinnedMediaIds;
      const params: unknown[] = [pinIds];
      const where = ["m.is_published = true", "m.status = 'published'", "m.deleted_at IS NULL", "m.published_at <= now()"];
      if (filter.type) { params.push(filter.type); where.push(`m.type = $${params.length}`); }
      if (filter.genreId) { params.push(filter.genreId); where.push(`EXISTS (SELECT 1 FROM media_genres mg JOIN genres g ON g.id=mg.genre_id WHERE mg.media_id=m.id AND (g.id=$${params.length} OR g.parent_id=$${params.length}))`); }
      if (filter.subgenreId) { params.push(filter.subgenreId); where.push(`EXISTS (SELECT 1 FROM media_genres mg WHERE mg.media_id=m.id AND mg.genre_id=$${params.length})`); }
      if (filter.collectionId) { params.push(filter.collectionId); where.push(`EXISTS (SELECT 1 FROM collection_media cm JOIN collections c ON c.id=cm.collection_id WHERE cm.media_id=m.id AND c.id=$${params.length} AND c.is_public=true)`); }
      const pinSql = `(CASE WHEN m.id = ANY($1::uuid[]) THEN 1 ELSE 0 END)`;
      if (cursor) { params.push(cursor.pinned, cursor.at, cursor.id); const n = params.length; where.push(`(${pinSql}, m.published_at, m.id) < ($${n-2}, $${n-1}::timestamptz, $${n}::uuid)`); }
      params.push(filter.limit + 1);
      const rows = await this.db.query(`SELECT m.id,m.published_at AS at,${pinSql} AS pinned FROM media m WHERE ${where.join(" AND ")} ORDER BY pinned DESC,m.published_at DESC,m.id DESC LIMIT $${params.length}`, params) as PageRow[];
      const page = rows.slice(0, filter.limit);
      const entities = page.length ? await this.db.getRepository(Media).findBy({ id: In(page.map((row) => row.id)) }) : [];
      const entityMap = new Map(entities.map((row) => [row.id, row]));
      const current = page.map((row) => entityMap.get(row.id)).filter((row): row is Media => !!row).map((row) => ({ ...row, pinned: Number(page.find((item) => item.id === row.id)?.pinned ?? 0) }));
      const items = await this.enrich(current, filter.lang);
      const last = page.at(-1);
      return { items, nextCursor: rows.length > filter.limit && last ? timelineCursor({ pinned: Number(last.pinned), at: new Date(last.at).toISOString(), id: last.id }) : null };
    };
    return filter.cursor ? load() : this.cached(key, 30, load);
  }
  private async enrich(media: TimelineRow[], lang: UserLocale) {
    if (!media.length) return [];
    const ids = media.map((row) => row.id);
    const seriesIds = media.filter((row) => row.type === MediaType.Series).map((row) => row.id);
    const [translations, genreLinks, images, firstEpisodes] = await Promise.all([
      this.db.getRepository(MediaTranslation).findBy({ mediaId: In(ids) }),
      this.db.query(`SELECT media_id,genre_id FROM media_genres WHERE media_id = ANY($1::uuid[])`, [ids]) as Promise<Array<{ media_id: string; genre_id: string }>>,
      this.db.getRepository(MediaImage).find({ where: { mediaId: In(ids) }, order: { sortOrder: "ASC" } }),
      seriesIds.length ? this.db.query(`SELECT DISTINCT ON (s.media_id) s.media_id, e.id AS episode_id, e.file_id
        FROM seasons s JOIN episodes e ON e.season_id=s.id
        JOIN files f ON f.id=e.file_id AND f.status='ready' AND f.channel_id IS NOT NULL AND f.telegram_message_id IS NOT NULL
        WHERE s.media_id=ANY($1::uuid[])
        ORDER BY s.media_id,s.number,e.number`, [seriesIds]) as Promise<Array<{ media_id: string; episode_id: string; file_id: string }>> : Promise.resolve([]),
    ]);
    const genreIds = [...new Set(genreLinks.map((link) => link.genre_id))];
    const imageIds = images.map((image) => image.id);
    const [genres, genreTranslations, imageTranslations] = await Promise.all([
      genreIds.length ? this.db.getRepository(Genre).findBy({ id: In(genreIds) }) : Promise.resolve([]),
      genreIds.length ? this.db.getRepository(GenreTranslation).findBy({ genreId: In(genreIds) }) : Promise.resolve([]),
      imageIds.length ? this.db.getRepository(MediaImageTranslation).findBy({ imageId: In(imageIds) }) : Promise.resolve([]),
    ]);
    const fileIds = [...new Set(media.flatMap((row) => [row.posterFileId, row.backdropFileId, row.trailerFileId, row.fileId]).concat(images.map((image) => image.fileId), firstEpisodes.map((episode) => episode.file_id)).filter((id): id is string => !!id))];
    const files = fileIds.length ? await this.db.getRepository(FileEntity).findBy({ id: In(fileIds) }) : [];
    const fileMap = new Map(files.map((file) => [file.id, file]));
    const genreMap = new Map(genres.map((genre) => [genre.id, genre]));
    return Promise.all(media.map(async (row) => {
      const title = this.pick(translations.filter((item) => item.mediaId === row.id), lang);
      const poster = row.posterFileId ? fileMap.get(row.posterFileId) : undefined;
      const backdrop = row.backdropFileId ? fileMap.get(row.backdropFileId) : undefined;
      const links = genreLinks.filter((link) => link.media_id === row.id).map((link) => genreMap.get(link.genre_id)).filter((genre): genre is Genre => !!genre);
      const localizedGenres = links.map((genre) => ({ id: genre.id, slug: genre.slug, parentId: genre.parentId, name: this.pick(genreTranslations.filter((item) => item.genreId === genre.id), lang)?.name ?? genre.slug }));
      const gallery = images.filter((image) => image.mediaId === row.id && fileMap.get(image.fileId)?.status === FileStatus.Ready);
      const firstEpisode = firstEpisodes.find((episode) => episode.media_id === row.id);
      const mainVideoFileId = row.type === MediaType.Movie ? row.fileId : firstEpisode?.file_id;
      const mainFile = mainVideoFileId ? fileMap.get(mainVideoFileId) : undefined;
      const albumSources = selectTimelineAlbum({
        ...row,
        mainVideoFileId: mainFile?.status === FileStatus.Ready && mainFile.channelId && mainFile.telegramMessageId !== null ? mainVideoFileId : null,
        mainEpisodeId: firstEpisode?.episode_id ?? null,
        trailerFileId: row.trailerFileId && fileMap.get(row.trailerFileId)?.status === FileStatus.Ready ? row.trailerFileId : null,
        backdropFileId: row.backdropFileId && backdrop?.status === FileStatus.Ready ? row.backdropFileId : null,
        posterFileId: row.posterFileId && poster?.status === FileStatus.Ready ? row.posterFileId : null,
      }, gallery);
      const album = await Promise.all(albumSources.map(async (source) => {
        const file = source.fileId ? fileMap.get(source.fileId) : undefined;
        const video = source.kind === "video";
        const fallback = backdrop?.status === FileStatus.Ready ? backdrop : poster?.status === FileStatus.Ready ? poster : undefined;
        const image = file ?? fallback;
        const thumbnailUrl = file?.thumbnailFileId ? `/files/${file.id}/thumbnail` : video
          ? fallback ? `/files/${fallback.id}/image` : null
          : file ? `/files/${file.id}/image` : null;
        const token = video && file && source.source !== "main" ? await this.jwt.signAsync({ type: "timeline-clip", fileId: file.id }, { secret: this.secret, expiresIn: 600 }) : null;
        return { id: source.id, source: source.source, kind: source.kind, fileId: source.fileId ?? "",
          episodeId: source.episodeId ?? null,
          thumbnailUrl, blurhash: image?.metadata?.blurhash ?? null,
          width: file?.width ?? null, height: file?.height ?? null,
          durationSec: video ? file?.durationSec ?? null : null,
          caption: this.pick(imageTranslations.filter((item) => item.imageId === source.id), lang)?.caption ?? "",
          previewUrl: source.externalUrl ?? (video ? token ? `/stream/${source.fileId}?token=${encodeURIComponent(token)}` : null : file ? `/files/${file.id}/image` : null) };
      }));
      return { id: row.id, slug: row.slug, type: row.type, title: title?.title ?? row.originalTitle ?? row.slug,
        description: title?.description ?? "", year: row.year, ageRating: row.ageRating, rating: row.rating,
        qualityBadges: row.qualityBadges, publishedAt: row.publishedAt, posterFileId: row.posterFileId,
        posterUrl: row.posterFileId ? `/files/${row.posterFileId}/image` : null, posterBlurhash: poster?.metadata?.blurhash ?? null,
        backdropUrl: row.backdropFileId ? `/files/${row.backdropFileId}/image` : null, backdropBlurhash: backdrop?.metadata?.blurhash ?? null,
        genres: localizedGenres, album };
    }));
  }
  async categories(lang: UserLocale) {
    return this.cached(`catalog:timeline:categories:${lang}`, 60, async () => {
      const [counts, genreCounts, rootCounts, collectionCounts, genres, translations, collections, collectionTranslations] = await Promise.all([
        this.db.query(`SELECT type,count(*)::int AS count FROM media WHERE is_published=true AND status='published' AND deleted_at IS NULL AND published_at<=now() GROUP BY type`) as Promise<Array<{ type: MediaType; count: number }>>,
        this.db.query(`SELECT g.id,count(DISTINCT m.id)::int AS count FROM genres g JOIN media_genres mg ON mg.genre_id=g.id JOIN media m ON m.id=mg.media_id WHERE m.is_published=true AND m.status='published' AND m.deleted_at IS NULL AND m.published_at<=now() GROUP BY g.id`) as Promise<Array<{ id: string; count: number }>>,
        this.db.query(`SELECT COALESCE(g.parent_id,g.id) AS id,count(DISTINCT m.id)::int AS count FROM genres g JOIN media_genres mg ON mg.genre_id=g.id JOIN media m ON m.id=mg.media_id WHERE m.is_published=true AND m.status='published' AND m.deleted_at IS NULL AND m.published_at<=now() GROUP BY COALESCE(g.parent_id,g.id)`) as Promise<Array<{ id: string; count: number }>>,
        this.db.query(`SELECT c.id,count(DISTINCT m.id)::int AS count FROM collections c JOIN collection_media cm ON cm.collection_id=c.id JOIN media m ON m.id=cm.media_id WHERE c.is_public=true AND m.is_published=true AND m.status='published' AND m.deleted_at IS NULL AND m.published_at<=now() GROUP BY c.id`) as Promise<Array<{ id: string; count: number }>>,
        this.db.getRepository(Genre).find({ order: { sortOrder: "ASC", slug: "ASC" } }), this.db.getRepository(GenreTranslation).find(),
        this.db.getRepository(Collection).findBy({ isPublic: true }), this.db.getRepository(CollectionTranslation).find(),
      ]);
      return { all: counts.reduce((sum, item) => sum + item.count, 0), movies: counts.find((item) => item.type === MediaType.Movie)?.count ?? 0,
        series: counts.find((item) => item.type === MediaType.Series)?.count ?? 0,
        genres: genres.map((genre) => ({ id: genre.id, slug: genre.slug, parentId: genre.parentId,
          name: this.pick(translations.filter((item) => item.genreId === genre.id), lang)?.name ?? genre.slug,
          count: (genre.parentId ? genreCounts : rootCounts).find((item) => item.id === genre.id)?.count ?? 0 })),
        collections: collections.map((item) => ({ id: item.id, slug: item.slug, name: this.pick(collectionTranslations.filter((row) => row.collectionId === item.id), lang)?.title ?? item.slug, count: collectionCounts.find((row) => row.id === item.id)?.count ?? 0 })) };
    });
  }
}
