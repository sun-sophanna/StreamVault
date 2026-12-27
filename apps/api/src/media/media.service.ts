import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  FileStatus,
  MediaStatus,
  MediaType,
  UserLocale,
} from "@streamvault/shared";
import { DataSource, In, IsNull } from "typeorm";
import { FileEntity } from "../files/file.entity";
import {
  CatalogQueryDto,
  CreateMediaDto,
  EpisodeDto,
  GenreDto,
  ProgressDto,
  SubtitleDto,
  UpdateEpisodeDto,
  UpdateMediaDto,
} from "./media.dto";
import {
  Episode,
  EpisodeTranslation,
  Favorite,
  Genre,
  GenreTranslation,
  Media,
  MediaTranslation,
  Season,
  Subtitle,
  WatchProgress,
} from "./media.entities";

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  private get media() {
    return this.db.getRepository(Media);
  }
  private get translations() {
    return this.db.getRepository(MediaTranslation);
  }
  private get genres() {
    return this.db.getRepository(Genre);
  }
  private get genreTranslations() {
    return this.db.getRepository(GenreTranslation);
  }
  private get seasons() {
    return this.db.getRepository(Season);
  }
  private get episodes() {
    return this.db.getRepository(Episode);
  }
  private get episodeTranslations() {
    return this.db.getRepository(EpisodeTranslation);
  }
  private get subtitles() {
    return this.db.getRepository(Subtitle);
  }
  private get favorites() {
    return this.db.getRepository(Favorite);
  }
  private get progress() {
    return this.db.getRepository(WatchProgress);
  }
  private get files() {
    return this.db.getRepository(FileEntity);
  }

  async catalog(query: CatalogQueryDto, locale: UserLocale) {
    const builder = this.media
      .createQueryBuilder("media")
      .where("media.is_published = true");
    if (query.type)
      builder.andWhere("media.type = :type", { type: query.type });
    if (query.genre)
      builder.innerJoin(
        "media.genres",
        "filterGenre",
        "(filterGenre.slug = :genre OR filterGenre.parent_id IN (SELECT childParent.id FROM genres childParent WHERE childParent.slug = :genre))",
        { genre: query.genre },
      );
    if (query.q?.trim())
      builder.andWhere(
        `(media.slug ILIKE :search OR EXISTS (SELECT 1 FROM media_translations mt WHERE mt.media_id = media.id AND mt.title ILIKE :search))`,
        { search: `%${query.q.trim().replace(/[\\%_]/g, "\\$&")}%` },
      );
    const [items, total] = await builder
      .orderBy("media.createdAt", "DESC")
      .addOrderBy("media.id", "ASC")
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return {
      items: await this.localizeMany(items, locale),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async collection(ids: string[], locale: UserLocale) {
    if (!ids.length) return [];
    const media = await this.media.findBy({ id: In(ids), isPublished: true });
    const localized = await this.localizeMany(media, locale);
    const byId = new Map(localized.map((item) => [item.id, item]));
    return ids.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
  }

  async home(locale: UserLocale, userId?: string) {
    const featured = await this.media.find({
      where: { isPublished: true, isFeatured: true },
      order: { createdAt: "DESC" },
      take: 5,
    });
    const recent = await this.media.find({
      where: { isPublished: true },
      order: { createdAt: "DESC" },
      take: 12,
    });
    const trending = await this.media
      .createQueryBuilder("media")
      .leftJoin("watch_progress", "watch", "watch.media_id = media.id")
      .where("media.is_published = true")
      .groupBy("media.id")
      .orderBy("COUNT(watch.id)", "DESC")
      .addOrderBy("media.createdAt", "DESC")
      .limit(12)
      .getMany();
    return {
      featured: await this.localizeMany(featured, locale),
      trending: await this.localizeMany(trending, locale),
      new: await this.localizeMany(recent, locale),
      continueWatching: userId
        ? await this.continueWatching(userId, locale)
        : [],
    };
  }

  async detail(slug: string, locale: UserLocale) {
    const media = await this.media.findOne({
      where: { slug, isPublished: true },
      relations: { genres: true },
    });
    if (!media) throw new NotFoundException("Media not found");
    const [localized] = await this.localizeMany([media], locale);
    if (!localized) throw new NotFoundException("Media not found");
    const genreRows = await this.genreTranslations.findBy({
      genreId: In(media.genres.map((genre) => genre.id)),
    });
    const genres = media.genres.map((genre) => ({
      id: genre.id,
      slug: genre.slug,
      name:
        this.pick(
          genreRows.filter((row) => row.genreId === genre.id),
          locale,
        )?.name ?? genre.slug,
    }));
    const subtitles = await this.subtitles.findBy({ mediaId: media.id });
    return { ...localized, genres, subtitles };
  }

  async publicEpisodes(slug: string, locale: UserLocale) {
    const media = await this.media.findOneBy({ slug, isPublished: true });
    if (!media || media.type !== MediaType.Series)
      throw new NotFoundException("Series not found");
    const seasons = await this.seasons.find({
      where: { mediaId: media.id },
      order: { number: "ASC" },
    });
    const episodes = seasons.length
      ? await this.episodes.find({
          where: { seasonId: In(seasons.map((s) => s.id)) },
          order: { number: "ASC" },
        })
      : [];
    const translations = episodes.length
      ? await this.episodeTranslations.findBy({
          episodeId: In(episodes.map((e) => e.id)),
        })
      : [];
    const subtitles = episodes.length
      ? await this.subtitles.findBy({
          episodeId: In(episodes.map((e) => e.id)),
        })
      : [];
    return seasons.map((season) => ({
      ...season,
      episodes: episodes
        .filter((episode) => episode.seasonId === season.id)
        .map((episode) => {
          const translation = this.pick(
            translations.filter((row) => row.episodeId === episode.id),
            locale,
          );
          return {
            ...episode,
            title: translation?.title ?? `Episode ${episode.number}`,
            description: translation?.description ?? "",
            locale: translation?.locale ?? null,
            subtitles: subtitles.filter(
              (subtitle) => subtitle.episodeId === episode.id,
            ),
          };
        }),
    }));
  }

  async favoritesList(userId: string, locale: UserLocale) {
    const rows = await this.favorites.findBy({ userId });
    const media = rows.length
      ? await this.media.findBy({
          id: In(rows.map((row) => row.mediaId)),
          isPublished: true,
        })
      : [];
    return this.localizeMany(media, locale);
  }

  async toggleFavorite(userId: string, mediaId: string) {
    await this.requirePublished(mediaId);
    const existing = await this.favorites.findOneBy({ userId, mediaId });
    if (existing) {
      await this.favorites.delete(existing.id);
      return { isFavorite: false };
    }
    await this.favorites.insert({ userId, mediaId });
    return { isFavorite: true };
  }

  async saveProgress(userId: string, dto: ProgressDto) {
    const media = await this.requirePublished(dto.mediaId);
    const episodeId = dto.episodeId ?? null;
    if (media.type === MediaType.Movie && episodeId)
      throw new BadRequestException("Movies do not have episodes");
    if (media.type === MediaType.Series && !episodeId)
      throw new BadRequestException("Episode is required for a series");
    if (episodeId) {
      const episode = await this.episodes
        .createQueryBuilder("episode")
        .innerJoin(Season, "season", "season.id = episode.season_id")
        .where("episode.id = :episodeId AND season.media_id = :mediaId", {
          episodeId,
          mediaId: media.id,
        })
        .getOne();
      if (!episode)
        throw new BadRequestException("Episode does not belong to this series");
    }
    const existing = await this.progress.findOneBy({
      userId,
      mediaId: media.id,
      episodeId: episodeId ?? IsNull(),
    });
    const saved = await this.progress.save(
      existing
        ? { ...existing, positionSec: dto.positionSec, updatedAt: new Date() }
        : this.progress.create({
            userId,
            mediaId: media.id,
            episodeId,
            positionSec: dto.positionSec,
          }),
    );
    if (!existing || Date.now() - existing.updatedAt.getTime() > 30 * 60_000)
      await this.db.query(
        `INSERT INTO play_events (user_id, media_id, episode_id) VALUES ($1, $2, $3)`,
        [userId, media.id, episodeId],
      );
    return saved;
  }

  async continueWatching(userId: string, locale: UserLocale) {
    const rows = await this.progress.find({
      where: { userId },
      order: { updatedAt: "DESC" },
      take: 20,
    });
    const media = rows.length
      ? await this.media.findBy({
          id: In(rows.map((row) => row.mediaId)),
          isPublished: true,
        })
      : [];
    const localized = await this.localizeMany(media, locale);
    const episodeIds = rows.flatMap((row) =>
      row.episodeId ? [row.episodeId] : [],
    );
    const episodes = episodeIds.length
      ? await this.episodes.findBy({ id: In(episodeIds) })
      : [];
    const fileIds = [
      ...media.flatMap((item) => (item.fileId ? [item.fileId] : [])),
      ...episodes.map((episode) => episode.fileId),
    ];
    const files = fileIds.length
      ? await this.files.findBy({ id: In(fileIds) })
      : [];
    const episodeById = new Map(
      episodes.map((episode) => [episode.id, episode]),
    );
    const fileById = new Map(files.map((file) => [file.id, file]));
    return rows.flatMap((row) => {
      const item = localized.find((entry) => entry.id === row.mediaId);
      const episode = row.episodeId
        ? episodeById.get(row.episodeId)
        : undefined;
      const durationSec =
        episode?.durationSec ??
        (episode
          ? fileById.get(episode.fileId)?.durationSec
          : item?.fileId
            ? fileById.get(item.fileId)?.durationSec
            : null) ??
        null;
      return item
        ? [
            {
              ...item,
              episodeId: row.episodeId,
              positionSec: row.positionSec,
              durationSec,
              updatedAt: row.updatedAt,
            },
          ]
        : [];
    });
  }

  async adminList() {
    const items = await this.media.find({
      relations: { genres: true },
      order: { createdAt: "DESC" },
    });
    const translations = items.length
      ? await this.translations.findBy({
          mediaId: In(items.map((item) => item.id)),
        })
      : [];
    return items.map((item) => ({
      ...item,
      translations: translations.filter((row) => row.mediaId === item.id),
    }));
  }
  async adminDetail(id: string) {
    const media = await this.media.findOne({
      where: { id },
      relations: { genres: true },
    });
    if (!media) throw new NotFoundException("Media not found");
    const seasons = await this.seasons.findBy({ mediaId: id });
    const episodes = seasons.length
      ? await this.episodes.findBy({
          seasonId: In(seasons.map((season) => season.id)),
        })
      : [];
    const episodeTranslations = episodes.length
      ? await this.episodeTranslations.findBy({
          episodeId: In(episodes.map((episode) => episode.id)),
        })
      : [];
    return {
      ...media,
      translations: await this.translations.findBy({ mediaId: id }),
      seasons: seasons.map((season) => ({
        ...season,
        episodes: episodes
          .filter((episode) => episode.seasonId === season.id)
          .map((episode) => ({
            ...episode,
            translations: episodeTranslations.filter(
              (row) => row.episodeId === episode.id,
            ),
          })),
      })),
      subtitles: await this.subtitles.findBy({ mediaId: id }),
    };
  }
  async adminEpisode(id: string) {
    const episode = await this.requireEpisode(id);
    return {
      ...episode,
      translations: await this.episodeTranslations.findBy({ episodeId: id }),
      subtitles: await this.subtitles.findBy({ episodeId: id }),
    };
  }
  async adminGenre(id: string) {
    const genre = await this.requireGenre(id);
    return {
      ...genre,
      translations: await this.genreTranslations.findBy({ genreId: id }),
    };
  }
  async adminSubtitles() {
    return this.subtitles.find();
  }
  async adminSubtitle(id: string) {
    const subtitle = await this.subtitles.findOneBy({ id });
    if (!subtitle) throw new NotFoundException("Subtitle not found");
    return subtitle;
  }

  async createMedia(dto: CreateMediaDto) {
    if (dto.isPublished || (dto.status && dto.status !== MediaStatus.Draft))
      throw new BadRequestException(
        "Create a draft, add an English translation, then publish",
      );
    await this.validateMediaFiles(dto);
    if (dto.trailerUrl && dto.trailerFileId)
      throw new BadRequestException("Choose a trailer URL or file");
    this.validateType(dto.type, dto.fileId ?? null);
    await this.uniqueSlug(dto.slug);
    return this.media.save(
      this.media.create({
        type: dto.type,
        slug: dto.slug,
        year: dto.year ?? null,
        rating: dto.rating == null ? null : String(dto.rating),
        posterFileId: dto.posterFileId ?? null,
        backdropFileId: dto.backdropFileId ?? null,
        fileId: dto.fileId ?? null,
        isPublished: false,
        status: MediaStatus.Draft,
        originalTitle: dto.originalTitle ?? null,
        releaseDate: dto.releaseDate ?? null,
        runtimeMinutes: dto.runtimeMinutes ?? null,
        country: dto.country ?? null,
        originalLanguage: dto.originalLanguage ?? null,
        audioLanguages: dto.audioLanguages ?? [],
        subtitleLanguages: dto.subtitleLanguages ?? [],
        ageRating: dto.ageRating ?? null,
        qualityBadges: dto.qualityBadges ?? [],
        studio: dto.studio ?? null,
        network: dto.network ?? null,
        publishAt: new Date(),
        publishedAt: null,
        isFeatured: dto.isFeatured ?? false,
        trailerUrl: dto.trailerUrl ?? null,
        trailerFileId: dto.trailerFileId ?? null,
        imdbId: dto.imdbId ?? null,
        tmdbId: dto.tmdbId ?? null,
        licenseNote: dto.licenseNote ?? null,
        licenseExpiresAt: dto.licenseExpiresAt
          ? new Date(dto.licenseExpiresAt)
          : null,
      }),
    );
  }

  async updateMedia(id: string, dto: UpdateMediaDto) {
    const media = await this.requireMedia(id);
    if (dto.isPublished !== undefined)
      throw new BadRequestException(
        "Use the publish endpoint to change visibility",
      );
    if (dto.slug && dto.slug !== media.slug) await this.uniqueSlug(dto.slug);
    await this.validateMediaFiles(dto);
    const type = dto.type ?? media.type;
    const fileId = dto.fileId === undefined ? media.fileId : dto.fileId;
    this.validateType(type, fileId ?? null);
    if (media.type !== type && (await this.seasons.existsBy({ mediaId: id })))
      throw new BadRequestException("Remove seasons before changing type");
    const nextStatus = dto.status ?? media.status;
    const publishAt =
      dto.publishAt === undefined
        ? media.publishAt
        : dto.publishAt
          ? new Date(dto.publishAt)
          : null;
    if (
      nextStatus === MediaStatus.Scheduled &&
      (!publishAt || publishAt <= new Date())
    )
      throw new BadRequestException("Scheduled media needs a future publishAt");
    const trailerUrl =
      dto.trailerUrl === undefined ? media.trailerUrl : dto.trailerUrl;
    const trailerFileId =
      dto.trailerFileId === undefined ? media.trailerFileId : dto.trailerFileId;
    if (trailerUrl && trailerFileId)
      throw new BadRequestException("Choose a trailer URL or file");
    Object.assign(media, {
      ...dto,
      rating:
        dto.rating === undefined
          ? media.rating
          : dto.rating === null
            ? null
            : String(dto.rating),
      type,
      fileId,
      status: nextStatus,
      publishAt: nextStatus === MediaStatus.Scheduled ? publishAt :
        nextStatus === MediaStatus.Draft ? (media.publishAt ?? new Date()) :
        nextStatus === MediaStatus.Published ? new Date() : null,
      licenseExpiresAt:
        dto.licenseExpiresAt === undefined
          ? media.licenseExpiresAt
          : dto.licenseExpiresAt
            ? new Date(dto.licenseExpiresAt)
            : null,
      isPublished: nextStatus === MediaStatus.Published,
      publishedAt: nextStatus === MediaStatus.Published ? (media.isPublished ? media.publishedAt ?? new Date() : new Date()) : media.publishedAt,
    });
    if (
      nextStatus === MediaStatus.Published ||
      nextStatus === MediaStatus.Scheduled
    )
      await this.checkPublish(media);
    return this.media.save(media);
  }

  async publish(id: string, isPublished: boolean) {
    const media = await this.requireMedia(id);
    if (isPublished) await this.checkPublish(media);
    if (isPublished && !media.isPublished) media.publishedAt = new Date();
    media.isPublished = isPublished;
    media.status = isPublished ? MediaStatus.Published : MediaStatus.Draft;
    media.publishAt = isPublished ? new Date() : media.publishAt;
    return this.media.save(media);
  }

  async publishDue(now = new Date()) {
    const due = await this.media
      .createQueryBuilder("media")
      .where("media.status = :status AND media.publish_at <= :now", {
        status: MediaStatus.Scheduled,
        now,
      })
      .orderBy("media.publishAt", "ASC")
      .take(100)
      .getMany();
    let published = 0;
    for (const item of due) {
      try {
        await this.checkPublish(item);
        const result = await this.media
          .createQueryBuilder()
          .update(Media)
          .set({
            status: MediaStatus.Published,
            isPublished: true,
            publishAt: now,
            publishedAt: now,
          })
          .where("id = :id AND status = :status AND publish_at <= :now", {
            id: item.id,
            status: MediaStatus.Scheduled,
            now,
          })
          .execute();
        published += result.affected ?? 0;
      } catch {
        this.logger.warn(`Scheduled media ${item.id} is not ready to publish`);
      }
    }
    return { published };
  }

  async deleteMedia(id: string) {
    await this.requireMedia(id);
    await this.media.softDelete(id);
  }

  async setMediaTranslation(
    mediaId: string,
    locale: UserLocale,
    title: string,
    description: string,
  ) {
    await this.requireMedia(mediaId);
    const existing = await this.translations.findOneBy({ mediaId, locale });
    return this.translations.save(
      existing
        ? { ...existing, title, description }
        : this.translations.create({ mediaId, locale, title, description }),
    );
  }

  async deleteMediaTranslation(mediaId: string, locale: UserLocale) {
    const media = await this.requireMedia(mediaId);
    if (
      (media.isPublished || media.status === MediaStatus.Scheduled) &&
      locale === UserLocale.English
    )
      throw new ConflictException(
        "Unpublish before deleting the English translation",
      );
    await this.translations.delete({ mediaId, locale });
  }

  async setGenres(mediaId: string, genreIds: string[]) {
    const media = await this.media.findOne({
      where: { id: mediaId },
      relations: { genres: true },
    });
    if (!media) throw new NotFoundException("Media not found");
    const genres = genreIds.length
      ? await this.genres.findBy({ id: In(genreIds) })
      : [];
    if (genres.length !== genreIds.length)
      throw new BadRequestException("Genre not found");
    media.genres = genres;
    return this.media.save(media);
  }

  async listGenres(locale: UserLocale) {
    const genres = await this.genres.find({
      order: { sortOrder: "ASC", slug: "ASC" },
    });
    const rows = genres.length
      ? await this.genreTranslations.findBy({
          genreId: In(genres.map((g) => g.id)),
        })
      : [];
    return genres.map((genre) => ({
      ...genre,
      name:
        this.pick(
          rows.filter((row) => row.genreId === genre.id),
          locale,
        )?.name ?? genre.slug,
    }));
  }
  async createGenre(dto: GenreDto) {
    if (await this.genres.existsBy({ slug: dto.slug }))
      throw new ConflictException("Genre slug already exists");
    await this.validateGenreParent(null, dto.parentId);
    return this.genres.save(
      this.genres.create({
        slug: dto.slug,
        parentId: dto.parentId ?? null,
        sortOrder: dto.sortOrder ?? 0,
        icon: dto.icon ?? null,
      }),
    );
  }
  async updateGenre(id: string, dto: Partial<GenreDto>) {
    const genre = await this.requireGenre(id);
    const existing = dto.slug
      ? await this.genres.findOneBy({ slug: dto.slug })
      : null;
    if (existing && existing.id !== id)
      throw new ConflictException("Genre slug already exists");
    if (dto.parentId !== undefined)
      await this.validateGenreParent(id, dto.parentId);
    await this.genres.update(id, {
      ...dto,
      parentId: dto.parentId === undefined ? genre.parentId : dto.parentId,
    });
    return this.requireGenre(id);
  }
  async deleteGenre(id: string) {
    await this.requireGenre(id);
    if (await this.genres.existsBy({ parentId: id }))
      throw new ConflictException("Move or delete subgenres first");
    await this.genres.delete(id);
  }
  async setGenreTranslation(genreId: string, locale: UserLocale, name: string) {
    await this.requireGenre(genreId);
    const existing = await this.genreTranslations.findOneBy({
      genreId,
      locale,
    });
    return this.genreTranslations.save(
      existing
        ? { ...existing, name }
        : this.genreTranslations.create({ genreId, locale, name }),
    );
  }
  async deleteGenreTranslation(genreId: string, locale: UserLocale) {
    await this.requireGenre(genreId);
    await this.genreTranslations.delete({ genreId, locale });
  }

  async createSeason(mediaId: string, number: number) {
    const media = await this.requireMedia(mediaId);
    if (media.type !== MediaType.Series)
      throw new BadRequestException("Seasons require a series");
    if (media.isPublished || media.status === MediaStatus.Scheduled)
      throw new ConflictException("Unpublish before adding a season");
    return this.seasons.save(this.seasons.create({ mediaId, number }));
  }
  async updateSeason(id: string, number: number) {
    await this.requireSeason(id);
    await this.seasons.update(id, { number });
    return this.requireSeason(id);
  }
  async deleteSeason(id: string) {
    const season = await this.requireSeason(id);
    if (
      [MediaStatus.Published, MediaStatus.Scheduled].includes(
        (await this.requireMedia(season.mediaId)).status,
      )
    )
      throw new ConflictException("Unpublish before deleting a season");
    await this.seasons.delete(id);
  }
  async createEpisode(seasonId: string, dto: EpisodeDto) {
    const season = await this.requireSeason(seasonId);
    if (
      [MediaStatus.Published, MediaStatus.Scheduled].includes(
        (await this.requireMedia(season.mediaId)).status,
      )
    )
      throw new ConflictException("Unpublish before adding an episode");
    await this.requireFile(dto.fileId, "video/");
    return this.episodes.save(
      this.episodes.create({
        seasonId,
        number: dto.number,
        fileId: dto.fileId,
        durationSec: dto.durationSec ?? null,
      }),
    );
  }
  async updateEpisode(id: string, dto: UpdateEpisodeDto) {
    await this.requireEpisode(id);
    if (dto.fileId) await this.requireFile(dto.fileId, "video/");
    await this.episodes.update(id, dto);
    return this.requireEpisode(id);
  }
  async deleteEpisode(id: string) {
    const episode = await this.requireEpisode(id);
    const season = await this.requireSeason(episode.seasonId);
    if (
      [MediaStatus.Published, MediaStatus.Scheduled].includes(
        (await this.requireMedia(season.mediaId)).status,
      )
    )
      throw new ConflictException("Unpublish before deleting an episode");
    await this.episodes.delete(id);
  }
  async setEpisodeTranslation(
    episodeId: string,
    locale: UserLocale,
    title: string,
    description: string,
  ) {
    await this.requireEpisode(episodeId);
    const existing = await this.episodeTranslations.findOneBy({
      episodeId,
      locale,
    });
    return this.episodeTranslations.save(
      existing
        ? { ...existing, title, description }
        : this.episodeTranslations.create({
            episodeId,
            locale,
            title,
            description,
          }),
    );
  }
  async deleteEpisodeTranslation(episodeId: string, locale: UserLocale) {
    const episode = await this.requireEpisode(episodeId);
    const season = await this.requireSeason(episode.seasonId);
    if (
      locale === UserLocale.English &&
      [MediaStatus.Published, MediaStatus.Scheduled].includes(
        (await this.requireMedia(season.mediaId)).status,
      )
    )
      throw new ConflictException(
        "Unpublish before deleting the English translation",
      );
    await this.episodeTranslations.delete({ episodeId, locale });
  }

  async createSubtitle(dto: SubtitleDto) {
    if (Boolean(dto.mediaId) === Boolean(dto.episodeId))
      throw new BadRequestException("Choose a media or episode owner");
    if (dto.mediaId) await this.requireMedia(dto.mediaId);
    if (dto.episodeId) await this.requireEpisode(dto.episodeId);
    await this.requireFile(dto.fileId);
    return this.subtitles.save(
      this.subtitles.create({
        ...dto,
        mediaId: dto.mediaId ?? null,
        episodeId: dto.episodeId ?? null,
      }),
    );
  }
  async updateSubtitle(id: string, dto: SubtitleDto) {
    if (!(await this.subtitles.existsBy({ id })))
      throw new NotFoundException("Subtitle not found");
    if (Boolean(dto.mediaId) === Boolean(dto.episodeId))
      throw new BadRequestException("Choose a media or episode owner");
    if (dto.mediaId) await this.requireMedia(dto.mediaId);
    if (dto.episodeId) await this.requireEpisode(dto.episodeId);
    await this.requireFile(dto.fileId);
    await this.subtitles.update(id, {
      ...dto,
      mediaId: dto.mediaId ?? null,
      episodeId: dto.episodeId ?? null,
    });
    return this.subtitles.findOneByOrFail({ id });
  }
  async deleteSubtitle(id: string) {
    if (!(await this.subtitles.existsBy({ id })))
      throw new NotFoundException("Subtitle not found");
    await this.subtitles.delete(id);
  }
  async adminSeasons(mediaId: string) {
    await this.requireMedia(mediaId);
    return this.seasons.find({ where: { mediaId }, order: { number: "ASC" } });
  }
  async adminEpisodes(seasonId: string) {
    await this.requireSeason(seasonId);
    return this.episodes.find({
      where: { seasonId },
      order: { number: "ASC" },
    });
  }
  async adminGenres() {
    const genres = await this.genres.find({
      order: { sortOrder: "ASC", slug: "ASC" },
    });
    const translations = genres.length
      ? await this.genreTranslations.findBy({
          genreId: In(genres.map((genre) => genre.id)),
        })
      : [];
    return genres.map((genre) => ({
      ...genre,
      translations: translations.filter((row) => row.genreId === genre.id),
    }));
  }

  async localizeMany(items: Media[], locale: UserLocale) {
    if (!items.length) return [];
    const rows = await this.translations.findBy({
      mediaId: In(items.map((item) => item.id)),
    });
    return items.map((item) => {
      const translation = this.pick(
        rows.filter((row) => row.mediaId === item.id),
        locale,
      );
      return {
        id: item.id,
        type: item.type,
        slug: item.slug,
        year: item.year,
        rating: item.rating === null ? null : Number(item.rating),
        posterFileId: item.posterFileId,
        backdropFileId: item.backdropFileId,
        fileId: item.fileId,
        originalTitle: item.originalTitle,
        releaseDate: item.releaseDate,
        runtimeMinutes: item.runtimeMinutes,
        country: item.country,
        originalLanguage: item.originalLanguage,
        audioLanguages: item.audioLanguages,
        subtitleLanguages: item.subtitleLanguages,
        ageRating: item.ageRating,
        qualityBadges: item.qualityBadges,
        studio: item.studio,
        network: item.network,
        status: item.status,
        publishAt: item.publishAt,
        isFeatured: item.isFeatured,
        trailerUrl: item.trailerUrl,
        trailerFileId: item.trailerFileId,
        imdbId: item.imdbId,
        tmdbId: item.tmdbId,
        licenseExpiresAt: item.licenseExpiresAt,
        createdAt: item.createdAt,
        title: translation?.title ?? item.slug,
        description: translation?.description ?? "",
        locale: translation?.locale ?? null,
      };
    });
  }
  private pick<T extends { locale: UserLocale }>(
    rows: T[],
    locale: UserLocale,
  ): T | undefined {
    return (
      rows.find((row) => row.locale === locale) ??
      rows.find((row) => row.locale === UserLocale.English)
    );
  }
  private async requireMedia(id: string) {
    const media = await this.media.findOneBy({ id });
    if (!media) throw new NotFoundException("Media not found");
    return media;
  }
  private async requirePublished(id: string) {
    const media = await this.media.findOneBy({ id, isPublished: true });
    if (!media) throw new NotFoundException("Media not found");
    return media;
  }
  private async requireGenre(id: string) {
    const genre = await this.genres.findOneBy({ id });
    if (!genre) throw new NotFoundException("Genre not found");
    return genre;
  }
  private async requireSeason(id: string) {
    const season = await this.seasons.findOneBy({ id });
    if (!season) throw new NotFoundException("Season not found");
    return season;
  }
  private async requireEpisode(id: string) {
    const episode = await this.episodes.findOneBy({ id });
    if (!episode) throw new NotFoundException("Episode not found");
    return episode;
  }
  private async requireFile(id: string, mimePrefix?: string) {
    const file = await this.files.findOneBy({ id, status: FileStatus.Ready });
    if (!file || (mimePrefix && !file.mime.startsWith(mimePrefix)))
      throw new BadRequestException(
        "Ready file of the required type not found",
      );
    return file;
  }
  private async validateMediaFiles(dto: Partial<CreateMediaDto>) {
    if (dto.fileId) await this.requireFile(dto.fileId, "video/");
    if (dto.posterFileId) await this.requireFile(dto.posterFileId, "image/");
    if (dto.backdropFileId)
      await this.requireFile(dto.backdropFileId, "image/");
    if (dto.trailerFileId) await this.requireFile(dto.trailerFileId, "video/");
  }
  private validateType(type: MediaType, fileId: string | null) {
    if (type === MediaType.Series && fileId)
      throw new BadRequestException("Series video belongs to an episode");
  }
  private async uniqueSlug(slug: string) {
    if (await this.media.existsBy({ slug }))
      throw new ConflictException("Media slug already exists");
  }
  private async validateGenreParent(
    id: string | null,
    parentId?: string | null,
  ) {
    if (!parentId) return;
    if (parentId === id)
      throw new BadRequestException("Genre cannot be its own parent");
    const parent = await this.requireGenre(parentId);
    if (parent.parentId)
      throw new BadRequestException("Genres have a maximum of two levels");
    if (id && (await this.genres.existsBy({ parentId: id })))
      throw new BadRequestException("A parent genre cannot become a subgenre");
  }
  private async checkPublish(media: Media) {
    if (
      !(await this.translations.existsBy({
        mediaId: media.id,
        locale: UserLocale.English,
      }))
    )
      throw new BadRequestException("English translation is required");
    if (media.type === MediaType.Movie) {
      if (!media.fileId)
        throw new BadRequestException("Movie video is required");
      await this.requireFile(media.fileId, "video/");
    } else {
      const episodes = await this.episodes
        .createQueryBuilder("episode")
        .innerJoin(Season, "season", "season.id = episode.season_id")
        .where("season.media_id = :id", { id: media.id })
        .getMany();
      if (!episodes.length)
        throw new BadRequestException("Series needs an episode");
      const count = await this.episodeTranslations.countBy({
        episodeId: In(episodes.map((episode) => episode.id)),
        locale: UserLocale.English,
      });
      if (count !== episodes.length)
        throw new BadRequestException(
          "Every episode needs an English translation",
        );
    }
  }
}
