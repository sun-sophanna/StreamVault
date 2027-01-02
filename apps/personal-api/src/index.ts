import { Hono, type MiddlewareHandler } from "hono";
import { accessKeyMatches, newClaims, sha256, signToken, validBindings, verifyToken } from "./auth";
import { rows } from "./db";
import { firstTelegramLocation, nativeTelegramLink } from "./telegram-link";
import type { Owner, PersonalBindings, SessionClaims } from "./types";

type AppEnv = { Bindings: PersonalBindings; Variables: { owner: Owner; claims: SessionClaims } };
const app = new Hono<AppEnv>();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function publicUser(owner: Owner) {
  return { id: owner.id, email: owner.email, displayName: owner.display_name, role: owner.role,
    status: owner.status, locale: owner.locale, theme: owner.theme, avatarFileId: owner.avatar_file_id,
    createdAt: owner.created_at, updatedAt: owner.updated_at };
}

async function ownerForSession(env: PersonalBindings, claims: SessionClaims, refreshHash?: string): Promise<Owner | null> {
  if (claims.sub !== env.PERSONAL_OWNER_USER_ID || !uuid.test(claims.sid)) return null;
  const result = await rows<Owner>(env, `SELECT u.id,u.email,u.display_name,u.role,u.status,u.locale,u.theme,u.avatar_file_id,
    u.auth_token_version,u.created_at,u.updated_at FROM users u JOIN auth_sessions s ON s.user_id=u.id
    WHERE u.id=$1::uuid AND s.id=$2::uuid AND s.revoked_at IS NULL AND u.deleted_at IS NULL AND u.status='active'
      AND u.auth_token_version=$3 AND ($4::text IS NULL OR s.refresh_token_hash=$4) LIMIT 1`,
  [claims.sub, claims.sid, claims.ver, refreshHash ?? null]);
  return result[0] ?? null;
}

async function issueTokens(env: PersonalBindings, owner: Owner, sessionId: string) {
  return {
    accessToken: await signToken(newClaims(owner.id, sessionId, owner.auth_token_version, "access"), env.PERSONAL_TOKEN_SECRET),
    refreshToken: await signToken(newClaims(owner.id, sessionId, owner.auth_token_version, "refresh"), env.PERSONAL_TOKEN_SECRET),
    user: publicUser(owner),
  };
}

app.use("*", async (c, next) => {
  if (!validBindings(c.env)) return c.json({ message: "Personal Mode is not configured" }, 503);
  const origin = c.req.header("Origin");
  if (origin && origin !== c.env.ALLOWED_ORIGIN) return c.json({ message: "Origin not allowed" }, 403);
  c.header("Vary", "Origin");
  c.header("Cache-Control", "no-store");
  if (origin) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    c.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  }
  if (c.req.method === "OPTIONS") return c.body(null, 204);
  await next();
});

app.get("/health", (c) => c.json({ status: "ok", mode: "personal" }));

app.post("/auth/login", async (c) => {
  const input: unknown = await c.req.json().catch(() => null);
  if (!input || typeof input !== "object") return c.json({ message: "Invalid credentials" }, 401);
  const { email, password } = input as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || typeof password !== "string" ||
    !await accessKeyMatches(password, c.env.PERSONAL_ACCESS_KEY_SHA256)) return c.json({ message: "Invalid credentials" }, 401);
  const owners = await rows<Owner>(c.env, `SELECT id,email,display_name,role,status,locale,theme,avatar_file_id,
    auth_token_version,created_at,updated_at FROM users WHERE id=$1::uuid AND email=$2 AND status='active' AND deleted_at IS NULL LIMIT 1`,
  [c.env.PERSONAL_OWNER_USER_ID, email]);
  const owner = owners[0];
  if (!owner) return c.json({ message: "Invalid credentials" }, 401);
  const sessionId = crypto.randomUUID();
  const tokens = await issueTokens(c.env, owner, sessionId);
  await rows(c.env, `INSERT INTO auth_sessions (id,user_id,refresh_token_hash,user_agent,created_at)
    VALUES ($1::uuid,$2::uuid,$3,$4,now())`, [sessionId, owner.id, await sha256(tokens.refreshToken), c.req.header("User-Agent")?.slice(0, 500) ?? null]);
  return c.json(tokens);
});

app.post("/auth/refresh", async (c) => {
  const input: unknown = await c.req.json().catch(() => null);
  const token = input && typeof input === "object" ? (input as { refreshToken?: unknown }).refreshToken : null;
  if (typeof token !== "string") return c.json({ message: "Invalid refresh token" }, 401);
  const claims = await verifyToken(token, c.env.PERSONAL_TOKEN_SECRET, "refresh");
  const owner = claims && await ownerForSession(c.env, claims, await sha256(token));
  if (!owner || !claims) return c.json({ message: "Invalid refresh token" }, 401);
  const next = await issueTokens(c.env, owner, claims.sid);
  const updated = await rows<{ id: string }>(c.env, `UPDATE auth_sessions SET refresh_token_hash=$1,last_used_at=now()
    WHERE id=$2::uuid AND refresh_token_hash=$3 AND revoked_at IS NULL RETURNING id`,
  [await sha256(next.refreshToken), claims.sid, await sha256(token)]);
  if (!updated.length) return c.json({ message: "Invalid refresh token" }, 401);
  return c.json(next);
});

const requireOwner: MiddlewareHandler<AppEnv> = async (c, next) => {
  const bearer = c.req.header("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const claims = bearer && await verifyToken(bearer, c.env.PERSONAL_TOKEN_SECRET, "access");
  const owner = claims && await ownerForSession(c.env, claims);
  if (!claims || !owner) return c.json({ message: "Unauthorized" }, 401);
  c.set("owner", owner);
  c.set("claims", claims);
  await next();
};

app.use("/*", async (c, next) => {
  if (c.req.path === "/health" || c.req.path === "/auth/login" || c.req.path === "/auth/refresh") return next();
  return requireOwner(c, next);
});

app.get("/auth/me", (c) => c.json(publicUser(c.get("owner"))));
app.post("/auth/logout", async (c) => {
  await rows(c.env, `UPDATE auth_sessions SET revoked_at=now(),refresh_token_hash=NULL WHERE id=$1::uuid AND user_id=$2::uuid`,
    [c.get("claims").sid, c.get("owner").id]);
  return c.json({ ok: true });
});

interface AlbumRow {
  id: string; slug: string; title: { en: string; km: string }; description: { en: string; km: string };
  album_date: string | null; rating: string; published_at: string; cover_file_id: string | null;
  model_id: string; model_slug: string; model_name: { en: string; km: string }; model_avatar_file_id: string | null;
  photo_count: number; video_count: number;
}
const localText = (value: { en?: string; km?: string } | null, lang: string) => (lang === "km" ? value?.km : value?.en)?.trim() || value?.en?.trim() || value?.km?.trim() || "";
const language = (input: string | undefined) => input === "km" ? "km" : "en";
const numberParam = (input: string | undefined, fallback: number, max: number) => {
  if (input === undefined) return fallback;
  const value = Number(input);
  return Number.isSafeInteger(value) && value >= 1 && value <= max ? value : null;
};
async function albumsEnabled(env: PersonalBindings): Promise<boolean> {
  const setting = await rows<{ enabled: boolean }>(env,
    `SELECT COALESCE((groups->'albums'->>'enabled')::boolean,false) AS enabled FROM site_settings WHERE id=1`);
  return setting[0]?.enabled ?? false;
}
const albumCursor = (row: AlbumRow) => btoa(JSON.stringify({ at: row.published_at, id: row.id })).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
function readAlbumCursor(value: string | undefined): { at: string; id: string } | null | false {
  if (!value) return null;
  try {
    const decoded = JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/"))) as { at?: unknown; id?: unknown };
    return typeof decoded.at === "string" && Number.isFinite(Date.parse(decoded.at)) && typeof decoded.id === "string" && uuid.test(decoded.id)
      ? { at: decoded.at, id: decoded.id } : false;
  } catch { return false; }
}

async function albumCategories(env: PersonalBindings, lang: string) {
  const categories = await rows<{ id: string; slug: string; name: { en: string; km: string }; count: number }>(env,
    `SELECT c.id,c.slug,c.name,count(DISTINCT a.id)::int AS count FROM album_categories c
     LEFT JOIN album_categories_map link ON link.category_id=c.id
     LEFT JOIN albums a ON a.id=link.album_id AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM album_models m WHERE m.id=a.model_id AND m.status='published' AND m.deleted_at IS NULL)
     WHERE c.status='published' AND c.deleted_at IS NULL GROUP BY c.id ORDER BY c.slug`);
  return categories.map((row) => ({ id: row.id, slug: row.slug, name: localText(row.name, lang), count: row.count }));
}

async function albumPage(env: PersonalBindings, query: { lang: string; limit: number; cursor: { at: string; id: string } | null; category?: string; model?: string }) {
  const data = await rows<AlbumRow>(env, `SELECT a.id,a.slug,a.title,a.description,a.album_date,a.rating,a.published_at,a.cover_file_id,
    m.id AS model_id,m.slug AS model_slug,m.name AS model_name,m.avatar_file_id AS model_avatar_file_id,
    (SELECT count(*)::int FROM album_items i WHERE i.album_id=a.id AND i.kind='image' AND i.deleted_at IS NULL) AS photo_count,
    (SELECT count(*)::int FROM album_items i WHERE i.album_id=a.id AND i.kind='video' AND i.deleted_at IS NULL) AS video_count
    FROM albums a JOIN album_models m ON m.id=a.model_id AND m.status='published' AND m.deleted_at IS NULL
    WHERE a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
      AND ($1::text IS NULL OR m.slug=$1)
      AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM album_categories_map ac JOIN album_categories c ON c.id=ac.category_id
        WHERE ac.album_id=a.id AND c.slug=$2 AND c.status='published' AND c.deleted_at IS NULL))
      AND ($3::timestamptz IS NULL OR (a.published_at,a.id)<($3::timestamptz,$4::uuid))
    ORDER BY a.published_at DESC,a.id DESC LIMIT $5`,
  [query.model ?? null, query.category ?? null, query.cursor?.at ?? null, query.cursor?.id ?? null, query.limit + 1]);
  const page = data.slice(0, query.limit);
  return { items: page.map((row) => ({ id: row.id, slug: row.slug, title: localText(row.title, query.lang),
    description: localText(row.description, query.lang), albumDate: row.album_date, rating: row.rating,
    publishedAt: row.published_at, coverFileId: row.cover_file_id, photoCount: row.photo_count, videoCount: row.video_count,
    model: { id: row.model_id, slug: row.model_slug, name: localText(row.model_name, query.lang), avatarFileId: row.model_avatar_file_id } })),
  nextCursor: data.length > query.limit && page.at(-1) ? albumCursor(page.at(-1)!) : null };
}

app.get("/albums/categories", async (c) => c.json(await albumsEnabled(c.env) ? await albumCategories(c.env, language(c.req.query("lang"))) : []));
app.get("/albums", async (c) => {
  const limit = numberParam(c.req.query("limit"), 10, 30);
  const cursor = readAlbumCursor(c.req.query("cursor"));
  if (!limit || cursor === false) return c.json({ message: "Invalid album page" }, 400);
  if (!await albumsEnabled(c.env)) return c.json({ items: [], nextCursor: null });
  return c.json(await albumPage(c.env, { lang: language(c.req.query("lang")), limit, cursor,
    category: c.req.query("category"), model: c.req.query("model") }));
});
app.get("/albums/home", async (c) => {
  if (!await albumsEnabled(c.env)) return c.json({ categories: [], models: [], albums: { items: [], nextCursor: null } });
  const lang = language(c.req.query("lang"));
  const [categories, models, albums] = await Promise.all([albumCategories(c.env, lang),
    rows<{ id: string; slug: string; name: { en: string; km: string }; avatar_file_id: string | null }>(c.env,
      `SELECT id,slug,name,avatar_file_id FROM album_models WHERE status='published' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 10`),
    albumPage(c.env, { lang, limit: 10, cursor: null })]);
  return c.json({ categories, models: models.map((row) => ({ id: row.id, slug: row.slug,
    name: localText(row.name, lang), avatarFileId: row.avatar_file_id })), albums });
});

app.get("/albums/:slug", async (c) => {
  if (!await albumsEnabled(c.env)) return c.json({ message: "Album not found" }, 404);
  const album = await rows<AlbumRow>(c.env, `SELECT a.id,a.slug,a.title,a.description,a.album_date,a.rating,a.published_at,a.cover_file_id,
    m.id AS model_id,m.slug AS model_slug,m.name AS model_name,m.avatar_file_id AS model_avatar_file_id,
    (SELECT count(*)::int FROM album_items i WHERE i.album_id=a.id AND i.kind='image' AND i.deleted_at IS NULL) AS photo_count,
    (SELECT count(*)::int FROM album_items i WHERE i.album_id=a.id AND i.kind='video' AND i.deleted_at IS NULL) AS video_count
    FROM albums a JOIN album_models m ON m.id=a.model_id AND m.status='published' AND m.deleted_at IS NULL
    WHERE a.slug=$1 AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL LIMIT 1`, [c.req.param("slug")]);
  const row = album[0];
  if (!row) return c.json({ message: "Album not found" }, 404);
  const lang = language(c.req.query("lang"));
  return c.json({ id: row.id, slug: row.slug, title: localText(row.title, lang), description: localText(row.description, lang),
    albumDate: row.album_date, rating: row.rating, publishedAt: row.published_at, coverFileId: row.cover_file_id,
    photoCount: row.photo_count, videoCount: row.video_count, model: { id: row.model_id, slug: row.model_slug,
      name: localText(row.model_name, lang), avatarFileId: row.model_avatar_file_id } });
});

app.get("/albums/:slug/items", async (c) => {
  if (!await albumsEnabled(c.env)) return c.json({ message: "Album not found" }, 404);
  const limit = numberParam(c.req.query("limit"), 30, 60);
  const offset = c.req.query("cursor") === undefined ? 0 : Number(c.req.query("cursor"));
  const type = c.req.query("type");
  if (!limit || !Number.isSafeInteger(offset) || offset < 0 || (type && type !== "image" && type !== "video"))
    return c.json({ message: "Invalid album items page" }, 400);
  const data = await rows<{ id: string; kind: string; caption: { en: string; km: string }; sort_order: number;
    width: number | null; height: number | null; duration_sec: number | null; blurhash: string | null;
    file_id: string; variant_320_file_id: string | null; variant_720_file_id: string | null;
    telegram_chat_id: string | null; telegram_message_id: number | null;
    file_chat_id: string | null; file_message_id: number | null; file_access_hash: string | null;
    original_chat_id: string | null; original_message_id: number | null;
    thumbnail_chat_id: string | null; thumbnail_message_id: number | null; thumbnail_access_hash: string | null;
    model_chat_id: string | null; model_access_hash: string | null;
  }>(c.env,
    `SELECT i.id,i.kind,i.caption,i.sort_order,i.width,i.height,i.duration_sec,i.blurhash,i.file_id,
      i.variant_320_file_id,i.variant_720_file_id,i.telegram_chat_id,i.telegram_message_id,
      source_channel.telegram_channel_id::text AS file_chat_id,source_file.telegram_message_id AS file_message_id,
      source_channel.access_hash::text AS file_access_hash,source_file.original_chat_id,source_file.original_message_id,
      thumb_channel.telegram_channel_id::text AS thumbnail_chat_id,thumb_file.telegram_message_id AS thumbnail_message_id,
      thumb_channel.access_hash::text AS thumbnail_access_hash,
      m.telegram_chat_id AS model_chat_id,m.telegram_access_hash AS model_access_hash
      FROM album_items i JOIN albums a ON a.id=i.album_id JOIN album_models m ON m.id=a.model_id
      LEFT JOIN files source_file ON source_file.id=i.file_id AND source_file.deleted_at IS NULL
      LEFT JOIN telegram_channels source_channel ON source_channel.id=source_file.channel_id
      LEFT JOIN files thumb_file ON thumb_file.id=i.variant_320_file_id AND thumb_file.deleted_at IS NULL
      LEFT JOIN telegram_channels thumb_channel ON thumb_channel.id=thumb_file.channel_id
      WHERE a.slug=$1 AND a.status='published' AND a.published_at<=now() AND a.deleted_at IS NULL
        AND m.status='published' AND m.deleted_at IS NULL AND i.deleted_at IS NULL
        AND ($2::text IS NULL OR i.kind=$2)
      ORDER BY i.sort_order,i.id OFFSET $3 LIMIT $4`, [c.req.param("slug"), type ?? null, offset, limit + 1]);
  const page = data.slice(0, limit);
  return c.json({ items: page.map((row) => {
    const location = firstTelegramLocation(
      { chatId: row.telegram_chat_id, messageId: row.telegram_message_id,
        accessHash: row.telegram_chat_id === row.model_chat_id ? row.model_access_hash : null },
      { chatId: row.file_chat_id, messageId: row.file_message_id, accessHash: row.file_access_hash },
      { chatId: row.original_chat_id, messageId: row.original_message_id },
    );
    const chatId = location?.chatId ?? null;
    const messageId = location?.messageId ?? null;
    return { id: row.id, kind: row.kind, caption: localText(row.caption, language(c.req.query("lang"))),
    width: row.width, height: row.height, durationSec: row.duration_sec, blurhash: row.blurhash,
    fileId: row.file_id, thumbnailFileId: row.variant_320_file_id, previewFileId: row.variant_720_file_id,
    telegramChatId: chatId, telegramMessageId: messageId, telegramAccessHash: location?.accessHash ?? null,
    thumbnailTelegramChatId: row.thumbnail_chat_id, thumbnailTelegramMessageId: row.thumbnail_message_id,
    thumbnailTelegramAccessHash: row.thumbnail_access_hash,
    nativeTelegramUrl: nativeTelegramLink(chatId, messageId) };
  }),
  nextCursor: data.length > limit ? String(offset + limit) : null });
});

app.get("/favorites", async (c) => {
  const data = await rows<{ media_id: string }>(c.env,
    `SELECT f.media_id FROM favorites f JOIN media m ON m.id=f.media_id AND m.deleted_at IS NULL WHERE f.user_id=$1::uuid`, [c.get("owner").id]);
  return c.json({ mediaIds: data.map((row) => row.media_id) });
});
app.post("/favorites/:mediaId/toggle", async (c) => {
  const mediaId = c.req.param("mediaId");
  if (!uuid.test(mediaId)) return c.json({ message: "Invalid media ID" }, 400);
  const ownerId = c.get("owner").id;
  const exists = await rows<{ id: string }>(c.env,
    `SELECT id FROM favorites WHERE user_id=$1::uuid AND media_id=$2::uuid LIMIT 1`, [ownerId, mediaId]);
  if (exists.length) {
    await rows(c.env, `DELETE FROM favorites WHERE user_id=$1::uuid AND media_id=$2::uuid`, [ownerId, mediaId]);
    return c.json({ isFavorite: false });
  }
  const inserted = await rows<{ id: string }>(c.env,
    `INSERT INTO favorites (user_id,media_id) SELECT $1::uuid,m.id FROM media m
      WHERE m.id=$2::uuid AND m.is_published=true AND m.deleted_at IS NULL ON CONFLICT (user_id,media_id) DO NOTHING RETURNING id`, [ownerId, mediaId]);
  if (!inserted.length) return c.json({ message: "Media not found" }, 404);
  return c.json({ isFavorite: true });
});

app.put("/watch/progress", async (c) => {
  const value: unknown = await c.req.json().catch(() => null);
  if (!value || typeof value !== "object") return c.json({ message: "Invalid progress" }, 400);
  const { mediaId, episodeId, positionSec } = value as { mediaId?: unknown; episodeId?: unknown; positionSec?: unknown };
  if (typeof mediaId !== "string" || !uuid.test(mediaId) || (episodeId != null && (typeof episodeId !== "string" || !uuid.test(episodeId))) ||
    typeof positionSec !== "number" || !Number.isSafeInteger(positionSec) || positionSec < 0)
    return c.json({ message: "Invalid progress" }, 400);
  const ownerId = c.get("owner").id;
  const media = await rows<{ type: string }>(c.env,
    `SELECT type FROM media WHERE id=$1::uuid AND is_published=true AND deleted_at IS NULL LIMIT 1`, [mediaId]);
  if (!media.length) return c.json({ message: "Media not found" }, 404);
  if ((media[0]!.type === "movie" && episodeId) || (media[0]!.type === "series" && !episodeId))
    return c.json({ message: "Invalid episode for title" }, 400);
  const previous = await rows<{ updated_at: string }>(c.env,
    `SELECT updated_at FROM watch_progress WHERE user_id=$1::uuid AND media_id=$2::uuid
      AND episode_id IS NOT DISTINCT FROM $3::uuid LIMIT 1`, [ownerId, mediaId, typeof episodeId === "string" ? episodeId : null]);
  const record = episodeId
    ? await rows<{ id: string }>(c.env, `INSERT INTO watch_progress (user_id,media_id,episode_id,position_sec,updated_at)
      SELECT $1::uuid,m.id,e.id,$4,now() FROM media m JOIN seasons s ON s.media_id=m.id JOIN episodes e ON e.season_id=s.id
      WHERE m.id=$2::uuid AND e.id=$3::uuid AND m.is_published=true AND m.deleted_at IS NULL
      ON CONFLICT (user_id,media_id,episode_id) WHERE episode_id IS NOT NULL DO UPDATE SET position_sec=EXCLUDED.position_sec,updated_at=now() RETURNING id`,
      [ownerId, mediaId, episodeId, positionSec])
    : await rows<{ id: string }>(c.env, `INSERT INTO watch_progress (user_id,media_id,episode_id,position_sec,updated_at)
      SELECT $1::uuid,m.id,NULL,$3,now() FROM media m WHERE m.id=$2::uuid AND m.is_published=true AND m.deleted_at IS NULL
      ON CONFLICT (user_id,media_id) WHERE episode_id IS NULL DO UPDATE SET position_sec=EXCLUDED.position_sec,updated_at=now() RETURNING id`,
      [ownerId, mediaId, positionSec]);
  if (!record.length) return c.json({ message: "Media not found" }, 404);
  if (!previous.length || Date.now() - new Date(previous[0]!.updated_at).getTime() > 30 * 60_000)
    await rows(c.env, `INSERT INTO play_events (user_id,media_id,episode_id) VALUES ($1::uuid,$2::uuid,$3::uuid)`,
      [ownerId, mediaId, typeof episodeId === "string" ? episodeId : null]);
  return c.json({ saved: true });
});
app.get("/watch/continue", async (c) => {
  const data = await rows<{ media_id: string; episode_id: string | null; position_sec: number; updated_at: string }>(c.env,
    `SELECT p.media_id,p.episode_id,p.position_sec,p.updated_at FROM watch_progress p JOIN media m ON m.id=p.media_id
      WHERE p.user_id=$1::uuid AND m.deleted_at IS NULL ORDER BY p.updated_at DESC LIMIT 30`, [c.get("owner").id]);
  return c.json({ items: data.map((row) => ({ mediaId: row.media_id, episodeId: row.episode_id,
    positionSec: row.position_sec, updatedAt: row.updated_at })) });
});
app.get("/watch/history", async (c) => {
  const data = await rows<{ media_id: string; episode_id: string | null; position_sec: number | null; started_at: string }>(c.env,
    `SELECT e.media_id,e.episode_id,e.started_at,p.position_sec FROM play_events e JOIN media m ON m.id=e.media_id
      LEFT JOIN watch_progress p ON p.user_id=e.user_id AND p.media_id=e.media_id
        AND p.episode_id IS NOT DISTINCT FROM e.episode_id
      WHERE e.user_id=$1::uuid AND m.deleted_at IS NULL ORDER BY e.started_at DESC LIMIT 100`, [c.get("owner").id]);
  return c.json({ items: data.map((row) => ({ mediaId: row.media_id, episodeId: row.episode_id,
    positionSec: row.position_sec, startedAt: row.started_at })) });
});

app.notFound((c) => c.json({ message: "Not found" }, 404));
app.onError(() => new Response(JSON.stringify({ message: "Internal server error" }),
  { status: 500, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }));

export default app;
