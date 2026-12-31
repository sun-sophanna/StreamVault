import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { UserLocale } from "@streamvault/shared";
import { DataSource, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { MediaService } from "../media/media.service";
import { SearchHistory } from "./search-history.entity";
import { SearchQueryDto, SearchSort } from "./search.dto";

interface FacetEntry {
  count: number;
  id?: string;
  slug?: string;
  year?: number;
  country?: string;
  quality?: string;
}
interface SearchFacets {
  genres: FacetEntry[];
  years: FacetEntry[];
  countries: FacetEntry[];
  qualities: FacetEntry[];
}
interface SearchAggregateRow {
  ids: string[];
  total: number;
  facets: SearchFacets;
}
interface Suggestion {
  kind: "title" | "person";
  id: string;
  slug: string | null;
  label: string;
}
interface GenreTreeRow {
  id: string;
  slug: string;
  parentId: string | null;
  sortOrder: number;
  icon: string | null;
  name: string;
  count: number;
}
interface GenreTreeNode extends GenreTreeRow {
  subgenres: GenreTreeNode[];
}

const score = (field: string, boost: number) => `
  CASE
    WHEN ${field} = term.value THEN 1000
    WHEN ${field} LIKE term.value || '%' THEN 700
    WHEN ${field} LIKE '%' || term.value || '%' THEN 400
    ELSE 100
  END + ${boost} + (similarity(${field}, term.value) * 100)::integer
`;
const match = (field: string) =>
  `(${field} LIKE '%' || term.value || '%' OR ${field} % term.value)`;

@Injectable()
export class SearchService {
  private readonly suggestions = new Map<
    string,
    { until: number; value: Suggestion[] }
  >();
  private readonly trees = new Map<
    UserLocale,
    { until: number; value: GenreTreeNode[] }
  >();

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(MediaService) private readonly media: MediaService,
    @InjectRepository(SearchHistory)
    private readonly history: Repository<SearchHistory>,
  ) {}

  private clean(value: string): string {
    return value
      .replace(/[%_\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  async search(query: SearchQueryDto, locale: UserLocale, userId?: string) {
    if (query.yearFrom && query.yearTo && query.yearFrom > query.yearTo)
      throw new BadRequestException("yearFrom must be at or before yearTo");
    const q = this.clean(query.q ?? "");
    const parameters: unknown[] = [];
    const bind = (value: unknown) => {
      parameters.push(value);
      return `$${parameters.length}`;
    };
    const conditions = [
      "m.status = 'published'",
      "m.is_published = true",
      "m.deleted_at IS NULL",
    ];
    const joins: string[] = [];
    let matchCte = "";
    if (q) {
      const term = bind(q);
      matchCte = `
        term AS (SELECT public.search_normalize(${term}::text) AS value),
        matches AS (
          SELECT mt.media_id, ${score("public.search_normalize(mt.title)", 80)} AS rank
          FROM media_translations mt CROSS JOIN term
          WHERE ${match("public.search_normalize(mt.title)")}
          UNION ALL
          SELECT m.id, ${score("public.search_normalize(m.original_title)", 60)}
          FROM media m CROSS JOIN term
          WHERE m.original_title IS NOT NULL AND ${match("public.search_normalize(m.original_title)")}
          UNION ALL
          SELECT m.id, ${score("public.search_normalize(m.slug)", 50)}
          FROM media m CROSS JOIN term
          WHERE ${match("public.search_normalize(m.slug)")}
          UNION ALL
          SELECT mp.media_id, ${score("public.search_normalize(pt.name)", 40)}
          FROM person_translations pt JOIN media_people mp ON mp.person_id = pt.person_id CROSS JOIN term
          WHERE ${match("public.search_normalize(pt.name)")}
          UNION ALL
          SELECT mg.media_id, ${score("public.search_normalize(tt.name)", 20)}
          FROM tag_translations tt JOIN media_tags mg ON mg.tag_id = tt.tag_id CROSS JOIN term
          WHERE ${match("public.search_normalize(tt.name)")}
        ),
        ranked AS (SELECT media_id, MAX(rank) AS rank FROM matches GROUP BY media_id),
      `;
      joins.push("JOIN ranked r ON r.media_id = m.id");
    }
    if (query.type) conditions.push(`m.type = ${bind(query.type)}::media_type`);
    const genreIds = query.genreIds ?? [];
    const subgenreIds = query.subgenreIds ?? [];
    if (genreIds.length || subgenreIds.length) {
      const parents = bind(genreIds);
      const children = bind(subgenreIds);
      conditions.push(`EXISTS (
        SELECT 1 FROM media_genres mg JOIN genres g ON g.id = mg.genre_id
        WHERE mg.media_id = m.id AND
          (g.id = ANY(${parents}::uuid[]) OR g.parent_id = ANY(${parents}::uuid[]) OR g.id = ANY(${children}::uuid[]))
      )`);
    }
    if (query.tagIds?.length) {
      const tags = bind(query.tagIds);
      conditions.push(
        `EXISTS (SELECT 1 FROM media_tags mt WHERE mt.media_id = m.id AND mt.tag_id = ANY(${tags}::uuid[]))`,
      );
    }
    const year = "COALESCE(EXTRACT(YEAR FROM m.release_date)::integer, m.year)";
    if (query.yearFrom)
      conditions.push(`${year} >= ${bind(query.yearFrom)}::integer`);
    if (query.yearTo)
      conditions.push(`${year} <= ${bind(query.yearTo)}::integer`);
    if (query.ratingMin !== undefined)
      conditions.push(`m.rating >= ${bind(query.ratingMin)}::numeric`);
    if (query.country) conditions.push(`m.country = ${bind(query.country)}`);
    if (query.language)
      conditions.push(`m.original_language = ${bind(query.language)}`);
    if (query.audioLanguage)
      conditions.push(`${bind(query.audioLanguage)} = ANY(m.audio_languages)`);
    if (query.subtitleLanguage)
      conditions.push(
        `${bind(query.subtitleLanguage)} = ANY(m.subtitle_languages)`,
      );
    if (query.quality)
      conditions.push(
        `${bind(query.quality)}::media_quality_badge = ANY(m.quality_badges)`,
      );
    if (query.ageRating)
      conditions.push(
        `m.age_rating = ${bind(query.ageRating)}::media_age_rating`,
      );

    let ordering: string;
    switch (query.sort) {
      case SearchSort.Rating:
        ordering = "m.rating DESC NULLS LAST, m.created_at DESC";
        break;
      case SearchSort.Popular:
        ordering =
          "(SELECT COUNT(*) FROM watch_progress wp WHERE wp.media_id = m.id) DESC, m.created_at DESC";
        break;
      case SearchSort.Title: {
        const lang = bind(locale);
        ordering = `COALESCE(
          (SELECT public.search_normalize(mt.title) FROM media_translations mt WHERE mt.media_id = m.id AND mt.locale = ${lang}::user_locale LIMIT 1),
          (SELECT public.search_normalize(mt.title) FROM media_translations mt WHERE mt.media_id = m.id AND mt.locale = 'en' LIMIT 1),
          public.search_normalize(m.original_title), public.search_normalize(m.slug)
        ) ASC`;
        break;
      }
      case SearchSort.Newest:
        ordering = "COALESCE(m.release_date::timestamptz, m.created_at) DESC";
        break;
      default:
        ordering = q ? "f.rank DESC, m.created_at DESC" : "m.created_at DESC";
    }
    const limit = bind(query.limit);
    const offset = bind((query.page - 1) * query.limit);
    const sql = `
      WITH ${matchCte}
      filtered AS MATERIALIZED (
        SELECT m.id, ${q ? "r.rank" : "0"} AS rank
        FROM media m ${joins.join(" ")}
        WHERE ${conditions.join(" AND ")}
      ),
      page AS (
        SELECT f.id, ROW_NUMBER() OVER (ORDER BY ${ordering}, m.id) AS ordinal
        FROM filtered f JOIN media m ON m.id = f.id
        ORDER BY ${ordering}, m.id LIMIT ${limit}::integer OFFSET ${offset}::integer
      )
      SELECT
        (SELECT COUNT(*)::integer FROM filtered) AS total,
        COALESCE((SELECT jsonb_agg(id ORDER BY ordinal) FROM page), '[]'::jsonb) AS ids,
        jsonb_build_object(
          'genres', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'count', count) ORDER BY count DESC, slug)
            FROM (
              SELECT g.id, g.slug, COUNT(DISTINCT f.id)::integer AS count
              FROM filtered f JOIN media_genres mg ON mg.media_id = f.id
              JOIN genres assigned ON assigned.id = mg.genre_id
              JOIN genres g ON g.id = assigned.id OR g.id = assigned.parent_id
              GROUP BY g.id, g.slug
            ) genre_counts
          ), '[]'::jsonb),
          'years', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('year', year, 'count', count) ORDER BY year DESC)
            FROM (
              SELECT COALESCE(EXTRACT(YEAR FROM m.release_date)::integer, m.year) AS year, COUNT(*)::integer AS count
              FROM filtered f JOIN media m ON m.id = f.id
              GROUP BY 1 HAVING COALESCE(EXTRACT(YEAR FROM m.release_date)::integer, m.year) IS NOT NULL
            ) year_counts
          ), '[]'::jsonb),
          'countries', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('country', country, 'count', count) ORDER BY count DESC, country)
            FROM (
              SELECT m.country, COUNT(*)::integer AS count
              FROM filtered f JOIN media m ON m.id = f.id
              WHERE m.country IS NOT NULL GROUP BY m.country
            ) country_counts
          ), '[]'::jsonb),
          'qualities', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('quality', quality, 'count', count) ORDER BY count DESC, quality)
            FROM (
              SELECT badge.quality::text AS quality, COUNT(*)::integer AS count
              FROM filtered f JOIN media m ON m.id = f.id
              CROSS JOIN LATERAL unnest(m.quality_badges) badge(quality)
              GROUP BY badge.quality
            ) quality_counts
          ), '[]'::jsonb)
        ) AS facets
    `;
    const rows = (await this.db.query(sql, parameters)) as SearchAggregateRow[];
    const result = rows[0] ?? {
      ids: [],
      total: 0,
      facets: { genres: [], years: [], countries: [], qualities: [] },
    };
    const items = await this.media.collection(result.ids, locale);
    if (q) {
      await this.db.query(
        `INSERT INTO catalog_search_history (user_id, query, normalized_query) VALUES ($1, $2::text, public.search_normalize($2::text))`,
        [userId ?? null, q],
      );
    }
    return {
      items,
      total: result.total,
      facets: result.facets,
      page: query.page,
      limit: query.limit,
    };
  }

  async suggest(raw: string, locale: UserLocale): Promise<Suggestion[]> {
    const q = this.clean(raw);
    if (q.length < 2) return [];
    const key = `${locale}:${q.toLowerCase()}`;
    const cached = this.suggestions.get(key);
    if (cached && cached.until > Date.now()) return cached.value;
    const sql = `
      WITH term AS (SELECT public.search_normalize($1::text) AS value),
      title_matches AS (
        SELECT mt.media_id AS id, ${score("public.search_normalize(mt.title)", 80)} AS rank
        FROM media_translations mt JOIN media m ON m.id = mt.media_id CROSS JOIN term
        WHERE m.status = 'published' AND m.is_published = true AND m.deleted_at IS NULL AND ${match("public.search_normalize(mt.title)")}
        UNION ALL
        SELECT m.id, ${score("public.search_normalize(m.original_title)", 60)}
        FROM media m CROSS JOIN term
        WHERE m.status = 'published' AND m.is_published = true AND m.deleted_at IS NULL AND m.original_title IS NOT NULL
          AND ${match("public.search_normalize(m.original_title)")}
      ),
      person_matches AS (
        SELECT pt.person_id AS id, ${score("public.search_normalize(pt.name)", 40)} AS rank
        FROM person_translations pt JOIN media_people mp ON mp.person_id = pt.person_id
        JOIN media m ON m.id = mp.media_id CROSS JOIN term
        WHERE m.status = 'published' AND m.is_published = true AND m.deleted_at IS NULL AND ${match("public.search_normalize(pt.name)")}
      ),
      suggestions AS (
        SELECT 'title'::text AS kind, id, MAX(rank) AS rank FROM title_matches GROUP BY id
        UNION ALL
        SELECT 'person'::text, id, MAX(rank) FROM person_matches GROUP BY id
      )
      SELECT s.kind, s.id, CASE WHEN s.kind = 'title' THEN m.slug ELSE NULL END AS slug,
        CASE WHEN s.kind = 'title' THEN COALESCE(
          (SELECT title FROM media_translations WHERE media_id = s.id AND locale = $2::user_locale LIMIT 1),
          (SELECT title FROM media_translations WHERE media_id = s.id AND locale = 'en' LIMIT 1),
          m.original_title, m.slug
        ) ELSE COALESCE(
          (SELECT name FROM person_translations WHERE person_id = s.id AND locale = $2::user_locale LIMIT 1),
          (SELECT name FROM person_translations WHERE person_id = s.id AND locale = 'en' LIMIT 1), ''
        ) END AS label
      FROM suggestions s LEFT JOIN media m ON m.id = s.id AND s.kind = 'title'
      ORDER BY s.rank DESC, s.id LIMIT 8
    `;
    const result = (await this.db.query(sql, [q, locale])) as Suggestion[];
    if (this.suggestions.size >= 256)
      this.suggestions.delete(this.suggestions.keys().next().value!);
    this.suggestions.set(key, { until: Date.now() + 30_000, value: result });
    return result;
  }

  async recent(userId: string) {
    const rows = (await this.db.query(
      `SELECT query, created_at AS "createdAt" FROM (
        SELECT DISTINCT ON (normalized_query) query, created_at
        FROM catalog_search_history WHERE user_id = $1
        ORDER BY normalized_query, created_at DESC
      ) recent ORDER BY created_at DESC LIMIT 20`,
      [userId],
    )) as Array<{ query: string; createdAt: Date }>;
    return rows;
  }

  async clearHistory(userId: string): Promise<void> {
    await this.history.delete({ userId });
  }

  async trending() {
    return (await this.db.query(`
      SELECT (ARRAY_AGG(query ORDER BY created_at DESC))[1] AS query,
        COUNT(*)::integer AS count
      FROM catalog_search_history
      WHERE created_at >= now() - interval '7 days'
      GROUP BY normalized_query
      ORDER BY count DESC, MAX(created_at) DESC LIMIT 10
    `)) as Array<{ query: string; count: number }>;
  }

  async genreTree(locale: UserLocale): Promise<GenreTreeNode[]> {
    const cached = this.trees.get(locale);
    if (cached && cached.until > Date.now()) return cached.value;
    const rows = (await this.db.query(
      `
      SELECT g.id, g.slug, g.parent_id AS "parentId", g.sort_order AS "sortOrder", g.icon,
        COALESCE(preferred.name, english.name, g.slug) AS name,
        COUNT(DISTINCT media.id)::integer AS count
      FROM genres g
      LEFT JOIN genre_translations preferred ON preferred.genre_id = g.id AND preferred.locale = $1::user_locale
      LEFT JOIN genre_translations english ON english.genre_id = g.id AND english.locale = 'en'
      LEFT JOIN genres assigned ON assigned.id = g.id OR assigned.parent_id = g.id
      LEFT JOIN media_genres mg ON mg.genre_id = assigned.id
      LEFT JOIN media ON media.id = mg.media_id AND media.status = 'published' AND media.is_published = true AND media.deleted_at IS NULL
      GROUP BY g.id, preferred.name, english.name
      ORDER BY g.sort_order, g.slug
    `,
      [locale],
    )) as GenreTreeRow[];
    const nodes = new Map(
      rows.map((row) => [row.id, { ...row, subgenres: [] as GenreTreeNode[] }]),
    );
    const roots: GenreTreeNode[] = [];
    for (const row of rows) {
      const node = nodes.get(row.id)!;
      if (row.parentId && nodes.has(row.parentId))
        nodes.get(row.parentId)!.subgenres.push(node);
      else roots.push(node);
    }
    this.trees.set(locale, { until: Date.now() + 60_000, value: roots });
    return roots;
  }
}
