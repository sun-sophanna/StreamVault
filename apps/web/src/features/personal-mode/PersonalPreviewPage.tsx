import { useEffect, useRef, useState, type FormEvent } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ImageOff, LogOut, Moon, Sun } from "lucide-react";
import type { TelegramClient } from "teleproto";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Checkbox } from "../../components/ui/checkbox";
import {
  personalApiUrl,
  personalRequest,
  PersonalApiError,
  type PersonalAlbum,
  type PersonalAlbumItem,
  type PersonalHome,
  type PersonalPage,
  type PersonalSession,
} from "./api";
import { clearRememberedTelegram, TelegramConnectionPanel, TelegramMediaTile } from "./TelegramMediaPanel";

const refreshStorageKey = "streamvault.personal.refresh";
let restoreSessionPromise: Promise<PersonalSession> | null = null;

function savedRefreshToken(): string | null {
  try { return localStorage.getItem(refreshStorageKey); } catch { return null; }
}

function saveRefreshToken(token: string | null) {
  try {
    if (token) localStorage.setItem(refreshStorageKey, token);
    else localStorage.removeItem(refreshStorageKey);
  } catch { /* A private browser may disable storage; memory-only login still works. */ }
}

function updateAlbumLocation(slug: string | null) {
  const url = new URL(window.location.href);
  if (slug) url.searchParams.set("album", slug);
  else url.searchParams.delete("album");
  window.history.replaceState(null, "", url);
}

export function PersonalPreviewPage() {
  const { t, i18n } = useTranslation("personal");
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const loggingOutRef = useRef(false);
  const [session, setSession] = useState<PersonalSession | null>(null);
  const [restoring, setRestoring] = useState(() => Boolean(savedRefreshToken()));
  const [rememberWorker, setRememberWorker] = useState(() => Boolean(savedRefreshToken()));
  const [category, setCategory] = useState<string | null>(null);
  const [albumSlug, setAlbumSlug] = useState<string | null>(() => new URLSearchParams(window.location.search).get("album"));
  const [albumUnavailable, setAlbumUnavailable] = useState(false);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === "light" ? "light" : "dark");
  const [telegramClient, setTelegramClient] = useState<TelegramClient | null>(null);
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const token = session?.accessToken;

  useEffect(() => {
    const saved = savedRefreshToken();
    if (!saved) { setRestoring(false); return; }
    let active = true;
    restoreSessionPromise ??= personalRequest<PersonalSession>("/auth/refresh", undefined, {
      method: "POST", body: JSON.stringify({ refreshToken: saved }),
    }).finally(() => { restoreSessionPromise = null; });
    void restoreSessionPromise.then((next) => {
      if (active && !loggingOutRef.current) {
        saveRefreshToken(next.refreshToken);
        setSession(next);
      }
    }).catch(() => { if (active && !loggingOutRef.current) saveRefreshToken(null); }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session?.refreshToken) return;
    let active = true;
    const interval = window.setInterval(() => {
      void personalRequest<PersonalSession>("/auth/refresh", undefined, {
        method: "POST", body: JSON.stringify({ refreshToken: session.refreshToken }),
      }).then((next) => {
        if (!active || loggingOutRef.current) return;
        if (savedRefreshToken()) saveRefreshToken(next.refreshToken);
        setSession(next);
      }).catch(() => {
        if (!active || loggingOutRef.current) return;
        saveRefreshToken(null);
        setSession(null);
        queryClient.clear();
      });
    }, 10 * 60_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [queryClient, session?.refreshToken]);

  const login = useMutation({
    mutationFn: ({ email, key }: { email: string; key: string; remember: boolean }) => personalRequest<PersonalSession>("/auth/login", undefined, {
      method: "POST", body: JSON.stringify({ email, password: key }),
    }),
    onSuccess: (value, variables) => {
      loggingOutRef.current = false;
      formRef.current?.reset();
      saveRefreshToken(variables.remember ? value.refreshToken : null);
      setSession(value);
    },
  });

  const home = useQuery({
    queryKey: ["personal", "home", language, token],
    queryFn: () => personalRequest<PersonalHome>(`/albums/home?lang=${language}`, token),
    enabled: Boolean(token),
  });
  const albums = useInfiniteQuery({
    queryKey: ["personal", "albums", language, category, token],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ lang: language, limit: "10" });
      if (category) params.set("category", category);
      if (pageParam) params.set("cursor", pageParam);
      return personalRequest<PersonalPage<PersonalAlbum>>(`/albums?${params}`, token);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(token),
  });
  const detail = useQuery({
    queryKey: ["personal", "album", albumSlug, language, token],
    queryFn: () => personalRequest<PersonalAlbum>(`/albums/${encodeURIComponent(albumSlug ?? "")}?lang=${language}`, token),
    enabled: Boolean(token && albumSlug),
  });
  const items = useInfiniteQuery({
    queryKey: ["personal", "items", albumSlug, language, token],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ lang: language, limit: "30" });
      if (pageParam) params.set("cursor", pageParam);
      return personalRequest<PersonalPage<PersonalAlbumItem>>(`/albums/${encodeURIComponent(albumSlug ?? "")}/items?${params}`, token);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(token && albumSlug),
  });

  useEffect(() => {
    if (!albumSlug || !detail.isError || !(detail.error instanceof PersonalApiError) || detail.error.status !== 404) return;
    setAlbumUnavailable(true);
    setAlbumSlug(null);
    updateAlbumLocation(null);
  }, [albumSlug, detail.error, detail.isError]);

  function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    login.mutate({ email: String(data.get("email") ?? "").trim(), key: String(data.get("key") ?? ""), remember: rememberWorker });
  }

  async function logout() {
    loggingOutRef.current = true;
    saveRefreshToken(null);
    await clearRememberedTelegram();
    if (telegramClient) await telegramClient.logOut().catch(() => telegramClient.disconnect());
    setTelegramClient(null);
    if (token) await personalRequest("/auth/logout", token, { method: "POST" }).catch(() => undefined);
    setSession(null);
    queryClient.clear();
  }

  function openAlbum(slug: string | null) {
    setAlbumUnavailable(false);
    setAlbumSlug(slug);
    updateAlbumLocation(slug);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("streamvault.theme", next);
  }

  return <main className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 text-foreground sm:px-6 sm:py-10">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">StreamVault</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void i18n.changeLanguage(language === "en" ? "km" : "en")} aria-label={t("language")}>{language === "en" ? "ខ្មែរ" : "English"}</Button>
        <Button variant="outline" size="icon" onClick={toggleTheme} aria-label={t("theme")}>{theme === "dark" ? <Sun /> : <Moon />}</Button>
        {session && <Button variant="outline" onClick={() => void logout()}><LogOut />{t("signOut")}</Button>}
      </div>
    </header>

    <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm leading-relaxed text-muted-foreground">
      {t("previewNotice")} <a className="font-semibold text-primary underline-offset-4 hover:underline" href="/">{t("currentWebsite")}</a>
    </div>

    {restoring ? <p role="status" className="text-center text-muted-foreground">{t("restoringSession")}</p> : !session ? <Card className="mx-auto max-w-md border border-border">
      <CardHeader><CardTitle className="text-xl">{t("signIn")}</CardTitle></CardHeader>
      <CardContent>
        <form ref={formRef} onSubmit={submitLogin} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-medium">{t("email")}<Input name="email" type="email" autoComplete="username" required /></label>
          <label className="block space-y-1.5 text-sm font-medium">{t("accessKey")}<Input name="key" type="password" autoComplete="off" required /></label>
          <p className="text-xs text-muted-foreground">{t("keyHint")}</p>
          <label htmlFor="remember-worker" className="flex items-center gap-2 text-sm"><Checkbox id="remember-worker" checked={rememberWorker} onCheckedChange={(checked) => setRememberWorker(Boolean(checked))} />{t("rememberWorker")}</label>
          {rememberWorker && <p className="text-xs text-muted-foreground">{t("rememberWarning")}</p>}
          {login.isError && <p role="alert" className="text-sm text-destructive">{t("loginFailed")}</p>}
          <Button type="submit" disabled={login.isPending} className="w-full">{login.isPending ? t("signingIn") : t("signIn")}</Button>
        </form>
      </CardContent>
    </Card> : <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("signedInAs", { name: session.user.displayName || session.user.email })}</p>
        <p className="text-xs text-muted-foreground">{t("apiAddress", { address: personalApiUrl })}</p>
      </div>
      {albumUnavailable && <p role="status" className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">{t("albumUnavailable")}</p>}
      {albumSlug ? <>
        <Button variant="ghost" onClick={() => openAlbum(null)}><ArrowLeft />{t("backToAlbums")}</Button>
        {detail.isPending ? <p role="status">{t("loading")}</p> : detail.isError ? <div role="alert" className="space-y-2"><p>{t("loadFailed")}</p><Button variant="outline" onClick={() => void detail.refetch()}>{t("retry")}</Button></div> : detail.data && <>
          <div>
            <h2 className="text-3xl font-bold">{detail.data.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{detail.data.model.name} · {t("photoCount", { count: detail.data.photoCount })} · {t("videoCount", { count: detail.data.videoCount })}</p>
            {detail.data.description && <p className="mt-4 max-w-3xl leading-relaxed">{detail.data.description}</p>}
          </div>
          <TelegramConnectionPanel client={telegramClient} onClientChange={setTelegramClient} />
          {items.isPending ? <p role="status">{t("loading")}</p> : items.isError ? <div role="alert" className="space-y-2"><p>{t("loadFailed")}</p><Button variant="outline" onClick={() => void items.refetch()}>{t("retry")}</Button></div> : <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {items.data?.pages.flatMap((page) => page.items).map((item, index) => <TelegramMediaTile key={item.id} item={item} index={index} client={telegramClient} />)}
            </div>
            {!items.data?.pages.some((page) => page.items.length) && <p className="text-muted-foreground">{t("noItems")}</p>}
            {items.hasNextPage && <Button variant="outline" onClick={() => void items.fetchNextPage()} disabled={items.isFetchingNextPage}>{items.isFetchingNextPage ? t("loading") : t("loadMore")}</Button>}
          </>}
        </>}
      </> : <>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{t("categories")}</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant={category ? "outline" : "default"} onClick={() => setCategory(null)}>{t("all")}</Button>
            {home.data?.categories.map((entry) => <Button key={entry.id} variant={category === entry.slug ? "default" : "outline"} onClick={() => setCategory(entry.slug)}>{entry.name} ({entry.count})</Button>)}
          </div>
        </section>
        {home.data?.models.length ? <section className="space-y-3"><h2 className="text-xl font-semibold">{t("models")}</h2><div className="flex flex-wrap gap-2">{home.data.models.map((model) => <span key={model.id} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm">{model.name}</span>)}</div></section> : null}
        <section className="space-y-4">
          <h2 className="text-2xl font-bold">{t("albums")}</h2>
          {albums.isPending ? <p role="status">{t("loading")}</p> : albums.isError ? <div role="alert" className="space-y-2"><p>{t("loadFailed")}</p><Button variant="outline" onClick={() => void albums.refetch()}>{t("retry")}</Button></div> : <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {albums.data?.pages.flatMap((page) => page.items).map((album) => <button key={album.id} type="button" onClick={() => openAlbum(album.slug)} className="overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none">
                <div className="grid aspect-video place-items-center bg-gradient-to-br from-violet-500/35 via-sky-500/25 to-fuchsia-500/35 text-muted-foreground"><ImageOff className="size-10" /></div>
                <div className="space-y-1 p-4"><h3 className="line-clamp-2 text-lg font-bold">{album.title}</h3><p className="text-sm text-muted-foreground">{album.model.name}</p><p className="text-xs text-muted-foreground">{t("photoCount", { count: album.photoCount })} · {t("videoCount", { count: album.videoCount })}</p></div>
              </button>)}
            </div>
            {!albums.data?.pages.some((page) => page.items.length) && <p className="text-muted-foreground">{t("noAlbums")}</p>}
            {albums.hasNextPage && <Button variant="outline" onClick={() => void albums.fetchNextPage()} disabled={albums.isFetchingNextPage}>{albums.isFetchingNextPage ? t("loading") : t("loadMore")}</Button>}
          </>}
        </section>
      </>}
    </>}
  </main>;
}
