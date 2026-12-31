import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  FileStatus,
  UserLocale,
  type LocalizedText,
} from "@streamvault/shared";
import { DataSource, In } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { SettingsService } from "../settings/settings.service";
import {
  AlbumCategory,
  AlbumEntity,
  AlbumItem,
  AlbumModel,
} from "./album.entities";

type AlbumCursor = { at: string; id: string };
type ItemCursor = { order: number; id: string };
type AlbumPageFilter = {
  limit: number;
  cursor?: string;
  category?: string;
  model?: string;
  lang: UserLocale;
};
type ItemPageFilter = {
  limit: number;
  cursor?: string;
  type?: "image" | "video";
  lang: UserLocale;
};
type ModelItemFilter = {
  limit: number;
  cursor?: string;
  type: "image" | "video";
  lang: UserLocale;
};
type ModelsPageFilter = {
  limit: number;
  cursor?: string;
  q?: string;
  category?: string;
  lang: UserLocale;
};
type CountRow = { album_id: string; photos: number; videos: number };
type PreviewRow = { id: string; album_id: string; position: number };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function albumCursor(value: AlbumCursor): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
export function parseAlbumCursor(value: string): AlbumCursor {
  try {
    const result = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as AlbumCursor;
    if (!Number.isFinite(Date.parse(result.at)) || !uuidPattern.test(result.id))
      throw new Error();
    return result;
  } catch {
    throw new BadRequestException("Invalid album cursor");
  }
}
export function itemCursor(value: ItemCursor): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
export function parseItemCursor(value: string): ItemCursor {
  try {
    const result = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as ItemCursor;
    if (
      !Number.isSafeInteger(result.order) ||
      result.order < 0 ||
      !uuidPattern.test(result.id)
    )
      throw new Error();
    return result;
  } catch {
    throw new BadRequestException("Invalid album item cursor");
  }
}
export function albumText(value: LocalizedText, lang: UserLocale): string {
  return value[lang]?.trim() || value.en?.trim() || value.km?.trim() || "";
}

@Injectable()
export class AlbumsPublicService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  private async enabled(): Promise<boolean> {
    return (await this.settings.publicConfig()).groups.albums?.enabled ?? false;
  }
  private async publishDue(): Promise<void> {
    await this.db
      .query(`UPDATE albums SET status='published', published_at=COALESCE(publish_at,now()), updated_at=now()
      WHERE status='scheduled' AND publish_at<=now() AND deleted_at IS NULL`);
  }
  private publicQuery() {
    return this.db
      .getRepository(AlbumEntity)
      .createQueryBuilder("album")
      .innerJoin(
        AlbumModel,
        "model",
        "model.id=album.model_id AND model.status='published' AND model.deleted_at IS NULL",
      )
      .where(
        "album.status='published' AND album.published_at<=now() AND album.deleted_at IS NULL",
      );
  }

  async page(filter: AlbumPageFilter) {
    if (!(await this.enabled())) return { items: [], nextCursor: null };
    await this.publishDue();
    const query = this.publicQuery();
    if (filter.category)
      query
        .innerJoin(
          AlbumCategory,
          "category",
          "category.slug=:category AND category.status='published' AND category.deleted_at IS NULL",
          { category: filter.category },
        )
        .innerJoin(
          "album_categories_map",
          "link",
          "link.album_id=album.id AND link.category_id=category.id",
        );
    if (filter.model)
      query.andWhere("model.slug=:model", { model: filter.model });
    if (filter.cursor) {
      const cursor = parseAlbumCursor(filter.cursor);
      query.andWhere(
        "(album.published_at,album.id) < (:at::timestamptz,:id::uuid)",
        cursor,
      );
    }
    const rows = await query
      .orderBy("album.publishedAt", "DESC")
      .addOrderBy("album.id", "DESC")
      .take(filter.limit + 1)
      .getMany();
    const page = rows.slice(0, filter.limit);
    const items = await this.summaries(page, filter.lang);
    const last = page.at(-1);
    return {
      items,
      nextCursor:
        rows.length > filter.limit && last?.publishedAt
          ? albumCursor({ at: last.publishedAt.toISOString(), id: last.id })
          : null,
    };
  }

  private async summaries(albums: AlbumEntity[], lang: UserLocale) {
    if (!albums.length) return [];
    const ids = albums.map((row) => row.id);
    const modelIds = [...new Set(albums.map((row) => row.modelId))];
    const [models, links, categories, counts, previews] = await Promise.all([
      this.db.getRepository(AlbumModel).findBy({ id: In(modelIds) }),
      this.db.query(
        `SELECT album_id,category_id FROM album_categories_map WHERE album_id=ANY($1::uuid[])`,
        [ids],
      ) as Promise<Array<{ album_id: string; category_id: string }>>,
      this.db.query(
        `SELECT c.* FROM album_categories c JOIN album_categories_map l ON l.category_id=c.id WHERE l.album_id=ANY($1::uuid[]) AND c.status='published' AND c.deleted_at IS NULL`,
        [ids],
      ) as Promise<AlbumCategory[]>,
      this.db.query(
        `SELECT album_id,count(*) FILTER (WHERE kind='image')::int AS photos,count(*) FILTER (WHERE kind='video')::int AS videos FROM album_items WHERE album_id=ANY($1::uuid[]) AND deleted_at IS NULL GROUP BY album_id`,
        [ids],
      ) as Promise<CountRow[]>,
      this.db.query(
        `SELECT id,album_id,position FROM (SELECT id,album_id,row_number() OVER (PARTITION BY album_id ORDER BY sort_order,id) AS position FROM album_items WHERE album_id=ANY($1::uuid[]) AND deleted_at IS NULL) ranked WHERE position<=5 ORDER BY album_id,position`,
        [ids],
      ) as Promise<PreviewRow[]>,
    ]);
    const previewIds = previews.map((row) => row.id);
    const previewItems = previewIds.length
      ? await this.db.getRepository(AlbumItem).findBy({ id: In(previewIds) })
      : [];
    const fileIds = [
      ...new Set(
        [
          ...albums.map((row) => row.coverFileId),
          ...models.map((row) => row.avatarFileId),
          ...previewItems.flatMap((row) => [
            row.fileId,
            row.thumbnailFileId,
            row.variant320FileId,
            row.variant720FileId,
            row.variant1280FileId,
          ]),
        ].filter((value): value is string => !!value),
      ),
    ];
    const files = fileIds.length
      ? await this.db.getRepository(FileEntity).findBy({ id: In(fileIds) })
      : [];
    const fileMap = new Map(files.map((file) => [file.id, file]));
    const modelMap = new Map(models.map((model) => [model.id, model]));
    const categoryMap = new Map(
      categories.map((category) => [category.id, category]),
    );
    return Promise.all(
      albums.map(async (album) => {
        const model = modelMap.get(album.modelId);
        const count = counts.find((row) => row.album_id === album.id);
        const preview = previews
          .filter((row) => row.album_id === album.id)
          .map((row) => previewItems.find((item) => item.id === row.id))
          .filter((item): item is AlbumItem => !!item);
        const cover = album.coverFileId
          ? fileMap.get(album.coverFileId)
          : undefined;
        const decorated = await Promise.all(
          preview.map((item) => this.itemDto(item, lang, fileMap, false)),
        );
        return {
          id: album.id,
          slug: album.slug,
          title: albumText(album.title, lang),
          description: albumText(album.description, lang),
          albumDate: album.albumDate,
          rating: album.rating,
          publishedAt: album.publishedAt,
          coverUrl:
            cover?.status === FileStatus.Ready
              ? `/files/${cover.id}/image`
              : null,
          coverBlurhash: cover?.metadata?.blurhash ?? null,
          model: model
            ? {
                id: model.id,
                slug: model.slug,
                name: albumText(model.name, lang),
                avatarUrl: model.avatarFileId
                  ? `/files/${model.avatarFileId}/image`
                  : null,
              }
            : null,
          categories: links
            .filter((link) => link.album_id === album.id)
            .map((link) => categoryMap.get(link.category_id))
            .filter((category): category is AlbumCategory => !!category)
            .map((category) => ({
              id: category.id,
              slug: category.slug,
              name: albumText(category.name, lang),
            })),
          photoCount: count?.photos ?? 0,
          videoCount: count?.videos ?? 0,
          previewItems: decorated.filter((item) => item !== null),
        };
      }),
    );
  }

  private async itemDto(
    item: AlbumItem,
    lang: UserLocale,
    files?: Map<string, FileEntity>,
    includeStream = true,
  ) {
    const file =
      files?.get(item.fileId) ??
      (await this.db.getRepository(FileEntity).findOneBy({ id: item.fileId }));
    if (!file || file.status !== FileStatus.Ready) return null;
    const thumbId =
      item.variant320FileId ??
      item.thumbnailFileId ??
      file.thumbnailFileId ??
      (item.kind === "image" ? item.fileId : null);
    const previewId = item.variant720FileId ?? item.fileId;
    const largeId = item.variant1280FileId ?? item.fileId;
    const token =
      item.kind === "video" && includeStream
        ? await this.jwt.signAsync(
            { type: "album-clip", fileId: item.fileId },
            {
              secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
              expiresIn: 600,
            },
          )
        : null;
    return {
      id: item.id,
      kind: item.kind,
      fileId: item.fileId,
      sortOrder: item.sortOrder,
      caption: albumText(item.caption, lang),
      width: item.width ?? file.metadata?.width ?? null,
      height: item.height ?? file.metadata?.height ?? null,
      durationSec: item.durationSec ?? file.durationSec,
      blurhash: item.blurhash ?? file.metadata?.blurhash ?? null,
      thumbnailUrl: thumbId ? `/files/${thumbId}/image` : null,
      previewUrl:
        item.kind === "video" && includeStream
          ? `/stream/${item.fileId}?token=${encodeURIComponent(token!)}`
          : item.kind === "video"
            ? thumbId ? `/files/${thumbId}/image` : ""
          : `/files/${previewId}/image`,
      largeUrl: item.kind === "image" ? `/files/${largeId}/image` : null,
      originalUrl: item.kind === "image" ? `/files/${item.fileId}/image` : null,
    };
  }

  async detail(slug: string, lang: UserLocale) {
    if (!(await this.enabled())) throw new NotFoundException("Album not found");
    await this.publishDue();
    const album = await this.publicQuery()
      .andWhere("album.slug=:slug", { slug })
      .getOne();
    if (!album) throw new NotFoundException("Album not found");
    return (await this.summaries([album], lang))[0];
  }

  async items(slug: string, filter: ItemPageFilter) {
    const album = await this.detail(slug, filter.lang);
    const query = this.db
      .getRepository(AlbumItem)
      .createQueryBuilder("item")
      .where("item.album_id=:albumId AND item.deleted_at IS NULL", {
        albumId: album!.id,
      });
    if (filter.type) query.andWhere("item.kind=:type", { type: filter.type });
    if (filter.cursor) {
      const cursor = parseItemCursor(filter.cursor);
      query.andWhere(
        "(item.sort_order,item.id) > (:order::integer,:id::uuid)",
        cursor,
      );
    }
    const rows = await query
      .orderBy("item.sortOrder", "ASC")
      .addOrderBy("item.id", "ASC")
      .take(filter.limit + 1)
      .getMany();
    const page = rows.slice(0, filter.limit);
    const items = (
      await Promise.all(page.map((item) => this.itemDto(item, filter.lang)))
    ).filter((item) => item !== null);
    const last = page.at(-1);
    return {
      items,
      nextCursor:
        rows.length > filter.limit && last
          ? itemCursor({ order: last.sortOrder, id: last.id })
          : null,
    };
  }

  async categories(lang: UserLocale) {
    if (!(await this.enabled())) return [];
    await this.publishDue();
    const rows = (await this.db.query(
      `SELECT c.id,c.slug,c.name,count(DISTINCT a.id)::int AS count FROM album_categories c
      LEFT JOIN album_categories_map link ON link.category_id=c.id
      LEFT JOIN albums a ON a.id=link.album_id AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM album_models m WHERE m.id=a.model_id AND m.status='published' AND m.deleted_at IS NULL)
      WHERE c.status='published' AND c.deleted_at IS NULL GROUP BY c.id ORDER BY c.slug`,
      [],
    )) as Array<{
      id: string;
      slug: string;
      name: LocalizedText;
      count: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: albumText(row.name, lang),
      count: row.count,
    }));
  }

  async home(lang: UserLocale) {
    const [categories, models, albums] = await Promise.all([
      this.categories(lang),
      this.models(lang),
      this.page({ limit: 10, lang }),
    ]);
    return { categories, models: models.slice(0, 10), albums };
  }

  async models(lang: UserLocale) {
    if (!(await this.enabled())) return [];
    await this.publishDue();
    const rows = (await this.db.query(
      `SELECT m.id,m.slug,m.name,m.bio,m.avatar_file_id,m.cover_file_id,
      count(DISTINCT a.id)::int AS album_count,
      count(DISTINCT i.id) FILTER (WHERE i.kind='image')::int AS photo_count,
      count(DISTINCT i.id) FILTER (WHERE i.kind='video')::int AS video_count
      FROM album_models m LEFT JOIN albums a ON a.model_id=m.id AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
      LEFT JOIN album_items i ON i.album_id=a.id AND i.deleted_at IS NULL
      WHERE m.status='published' AND m.deleted_at IS NULL GROUP BY m.id ORDER BY album_count DESC,m.slug`,
      [],
    )) as Array<{
      id: string;
      slug: string;
      name: LocalizedText;
      bio: LocalizedText;
      avatar_file_id: string | null;
      cover_file_id: string | null;
      album_count: number;
      photo_count: number;
      video_count: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: albumText(row.name, lang),
      bio: albumText(row.bio, lang),
      avatarUrl: row.avatar_file_id
        ? `/files/${row.avatar_file_id}/image`
        : null,
      coverUrl: row.cover_file_id ? `/files/${row.cover_file_id}/image` : null,
      albumCount: row.album_count,
      photoCount: row.photo_count,
      videoCount: row.video_count,
    }));
  }

  async modelsPage(filter: ModelsPageFilter) {
    const offset = filter.cursor === undefined ? 0 : Number(filter.cursor);
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw new BadRequestException("Invalid models cursor");
    let rows = await this.models(filter.lang);
    if (filter.q?.trim()) {
      const needle = filter.q.trim().toLocaleLowerCase();
      rows = rows.filter((row) =>
        row.name.toLocaleLowerCase().includes(needle),
      );
    }
    if (filter.category) {
      const linked = (await this.db.query(
        `SELECT DISTINCT m.slug FROM album_models m
        JOIN albums a ON a.model_id=m.id AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
        JOIN album_categories_map link ON link.album_id=a.id
        JOIN album_categories c ON c.id=link.category_id AND c.slug=$1 AND c.status='published' AND c.deleted_at IS NULL
        WHERE m.status='published' AND m.deleted_at IS NULL`,
        [filter.category],
      )) as Array<{ slug: string }>;
      const slugs = new Set(linked.map((row) => row.slug));
      rows = rows.filter((row) => slugs.has(row.slug));
    }
    const items = rows.slice(offset, offset + filter.limit);
    return {
      items,
      nextCursor:
        offset + filter.limit < rows.length
          ? String(offset + filter.limit)
          : null,
    };
  }

  async model(slug: string, lang: UserLocale) {
    const model = (await this.models(lang)).find((row) => row.slug === slug);
    if (!model) throw new NotFoundException("Model not found");
    return model;
  }

  async modelItems(slug: string, filter: ModelItemFilter) {
    await this.model(slug, filter.lang);
    const offset = filter.cursor === undefined ? 0 : Number(filter.cursor);
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw new BadRequestException("Invalid model item cursor");
    const rows = (await this.db.query(
      `SELECT i.id, a.slug AS album_slug, a.title AS album_title
      FROM album_items i JOIN albums a ON a.id=i.album_id JOIN album_models m ON m.id=a.model_id
      WHERE m.slug=$1 AND m.status='published' AND m.deleted_at IS NULL
        AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
        AND i.deleted_at IS NULL AND i.kind=$2
      ORDER BY a.published_at DESC,a.id DESC,i.sort_order,i.id OFFSET $3 LIMIT $4`,
      [slug, filter.type, offset, filter.limit + 1],
    )) as Array<{ id: string; album_slug: string; album_title: LocalizedText }>;
    const page = rows.slice(0, filter.limit);
    const items = page.length
      ? await this.db
          .getRepository(AlbumItem)
          .findBy({ id: In(page.map((row) => row.id)) })
      : [];
    const files = items.length
      ? await this.db
          .getRepository(FileEntity)
          .findBy({ id: In(items.map((row) => row.fileId)) })
      : [];
    const fileMap = new Map(files.map((file) => [file.id, file]));
    const decorated = await Promise.all(
      page.map(async (row) => {
        const item = items.find((candidate) => candidate.id === row.id);
        if (!item) return null;
        const value = await this.itemDto(item, filter.lang, fileMap);
        return value
          ? {
              ...value,
              albumSlug: row.album_slug,
              albumTitle: albumText(row.album_title, filter.lang),
            }
          : null;
      }),
    );
    return {
      items: decorated.filter((item) => item !== null),
      nextCursor:
        rows.length > filter.limit ? String(offset + filter.limit) : null,
    };
  }

  async category(slug: string, lang: UserLocale) {
    const category = (await this.categories(lang)).find(
      (row) => row.slug === slug,
    );
    if (!category) throw new NotFoundException("Category not found");
    return category;
  }
}
