import { BadGatewayException, Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

interface TmdbItem {
  id: number;
  title?: string; original_title?: string; name?: string; original_name?: string;
  release_date?: string; first_air_date?: string; overview?: string;
  poster_path?: string | null; backdrop_path?: string | null;
  runtime?: number | null; episode_run_time?: number[];
  genres?: Array<{ id: number; name: string }>;
}
const imageUrl = (path: string | null | undefined) => path && /^\/[a-zA-Z0-9_/.-]+$/u.test(path) ? `https://image.tmdb.org/t/p/w500${path}` : null;

@Injectable()
export class TmdbMatchService {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}
  enabled() { return Boolean(this.config.get<string>("TMDB_API_KEY")); }
  private async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const key = this.config.get<string>("TMDB_API_KEY");
    if (!key) throw new ServiceUnavailableException("TMDB is not configured");
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    url.searchParams.set("api_key", key);
    url.searchParams.set("language", "en-US");
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    try {
      const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`TMDB HTTP ${response.status}`);
      return await response.json() as T;
    } catch {
      throw new BadGatewayException("TMDB is temporarily unavailable");
    }
  }
  async search(title: string, year: number | undefined, type: "movie" | "tv") {
    const result = await this.get<{ results: TmdbItem[] }>(`search/${type}`, {
      query: title, ...(year ? { [type === "movie" ? "year" : "first_air_date_year"]: String(year) } : {}),
    });
    return result.results.slice(0, 10).map((item) => ({ id: item.id, title: item.title ?? item.name ?? "",
      originalTitle: item.original_title ?? item.original_name ?? "",
      releaseDate: item.release_date ?? item.first_air_date ?? "",
      description: item.overview ?? "", posterUrl: imageUrl(item.poster_path), backdropUrl: imageUrl(item.backdrop_path) }));
  }
  async details(id: number, type: "movie" | "tv") {
    const item = await this.get<TmdbItem>(`${type}/${id}`);
    return { id: item.id, title: item.title ?? item.name ?? "", originalTitle: item.original_title ?? item.original_name ?? "",
      description: item.overview ?? "", releaseDate: item.release_date ?? item.first_air_date ?? "",
      runtimeMinutes: item.runtime ?? item.episode_run_time?.[0] ?? null,
      genreNames: item.genres?.map((genre) => genre.name) ?? [],
      posterUrl: imageUrl(item.poster_path), backdropUrl: imageUrl(item.backdrop_path) };
  }
}
