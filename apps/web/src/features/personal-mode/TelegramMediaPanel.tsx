import { useEffect, useRef, useState, type FormEvent } from "react";
import type { TelegramClient } from "teleproto";
import { ExternalLink, ImageOff, Loader2, Play, Video } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { nativeTelegramUrl, type PersonalAlbumItem } from "./api";
import { clearRememberedTelegram, loadRememberedTelegram, rememberTelegram, type RememberedTelegram } from "./telegramDevice";
import { downloadTelegramShortVideo, downloadTelegramThumbnail } from "./telegramMedia";

type PromptField = "phone" | "code" | "password" | "email" | "emailCode";
type Prompt = { field: PromptField; resolve: (value: string) => void; reject: (error: Error) => void };
export { clearRememberedTelegram } from "./telegramDevice";

export function TelegramConnectionPanel({ client, onClientChange }: {
  client: TelegramClient | null;
  onClientChange: (client: TelegramClient | null) => void;
}) {
  const { t } = useTranslation("personal");
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remember, setRemember] = useState(false);
  const [saved, setSaved] = useState<RememberedTelegram | null>(null);

  useEffect(() => {
    let active = true;
    void loadRememberedTelegram().then((value) => {
      if (!active) return;
      setSaved(value);
      if (value) setRemember(true);
    });
    return () => { active = false; };
  }, []);

  function ask(field: PromptField): Promise<string> {
    return new Promise<string>((resolve, reject) => setPrompt({ field, resolve, reject }));
  }

  async function connect(apiId: number, apiHash: string, persist: boolean, form?: HTMLFormElement, savedSession = "") {
    if (!Number.isSafeInteger(apiId) || apiId < 1 || !apiHash) {
      setError(t("telegramInvalidCredentials"));
      return;
    }
    setBusy(true);
    setError(null);
    let nextClient: TelegramClient | null = null;
    let telegramError: string | null = null;
    try {
      const [{ TelegramClient }, { StringSession }] = await Promise.all([import("teleproto"), import("teleproto/sessions")]);
      const telegramSession = new StringSession(savedSession);
      nextClient = new TelegramClient(telegramSession, apiId, apiHash, { connectionRetries: 2 });
      await nextClient.start({
        phoneNumber: () => ask("phone"),
        phoneCode: () => ask("code"),
        password: () => ask("password"),
        emailAddress: () => ask("email"),
        emailVerification: () => ask("emailCode"),
        onError: async (reason) => {
          const code = "errorMessage" in reason && typeof reason.errorMessage === "string" ? reason.errorMessage : reason.message;
          telegramError = code;
          setError(code);
          // Teleproto turns a true return into AUTH_USER_CANCEL. Let invalid
          // codes/passwords prompt again; preserve other Telegram errors below.
          return !["PHONE_CODE_INVALID", "PASSWORD_HASH_INVALID", "EMAIL_CODE_INVALID"].includes(code);
        },
      });
      setError(null);
      if (persist) {
        try {
          const value = { apiId, apiHash, session: telegramSession.save() };
          await rememberTelegram(value);
          setSaved(value);
        } catch { setError(t("telegramRememberFailed")); }
      } else {
        await clearRememberedTelegram();
        setSaved(null);
      }
      onClientChange(nextClient);
      form?.reset();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : t("telegramConnectFailed");
      setError(message === "AUTH_USER_CANCEL" && telegramError ? telegramError : message);
      if (nextClient) await nextClient.destroy().catch(() => undefined);
    } finally {
      setPrompt(null);
      setBusy(false);
    }
  }

  function submitConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void connect(Number(data.get("apiId")), String(data.get("apiHash") ?? "").trim(), remember, event.currentTarget);
  }

  function submitPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("answer") ?? "").trim();
    if (!value || !prompt) return;
    setError(null);
    prompt.resolve(value);
    setPrompt(null);
  }

  async function disconnect() {
    onClientChange(null);
    if (client) await client.logOut().catch(() => client.disconnect());
    await clearRememberedTelegram();
    setSaved(null);
    setRemember(false);
  }

  return <div className="space-y-4 rounded-xl border border-border bg-card p-4 text-sm">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-base font-semibold">{t("telegramTitle")}</h3><p className="mt-1 text-muted-foreground">{client ? t("telegramConnected") : t("telegramExplanation")}</p></div>
      {client && <Button variant="outline" onClick={() => void disconnect()}>{t("telegramDisconnect")}</Button>}
    </div>
    {!client && saved && !prompt && <div className="flex flex-wrap items-center gap-2">
      <Button type="button" disabled={busy} onClick={() => void connect(saved.apiId, saved.apiHash, true, undefined, saved.session)}>{busy ? <Loader2 className="animate-spin" /> : null}{t("telegramReconnect")}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void disconnect()}>{t("telegramForget")}</Button>
    </div>}
    {!client && !prompt && <form onSubmit={submitConnection} className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
      <label className="space-y-1.5 font-medium">{t("telegramApiId")}<Input name="apiId" type="number" min="1" required inputMode="numeric" /></label>
      <label className="space-y-1.5 font-medium">{t("telegramApiHash")}<Input name="apiHash" type="password" required autoComplete="off" /></label>
      <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}{busy ? t("telegramConnecting") : t("telegramConnect")}</Button>
    </form>}
    {!client && !prompt && <label htmlFor="remember-telegram" className="flex items-center gap-2"><Checkbox id="remember-telegram" checked={remember} onCheckedChange={(checked) => setRemember(Boolean(checked))} />{t("telegramRemember")}</label>}
    {!client && remember && <p className="text-xs text-muted-foreground">{t("telegramRememberWarning")}</p>}
    {prompt && <form onSubmit={submitPrompt} className="flex flex-wrap items-end gap-2">
      <label className="min-w-48 flex-1 space-y-1.5 font-medium">{t(`telegramPrompt.${prompt.field}`)}<Input name="answer" type={prompt.field === "password" ? "password" : "text"} autoFocus required autoComplete="off" /></label>
      <Button type="submit">{t("telegramContinue")}</Button>
      <Button type="button" variant="outline" onClick={() => { prompt.reject(new Error(t("telegramCanceled"))); setPrompt(null); }}>{t("telegramCancel")}</Button>
    </form>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!client && <p className="text-xs text-muted-foreground">{t("telegramPrivacy")} <a href="https://my.telegram.org" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">{t("telegramGetApiKeys")}</a></p>}
  </div>;
}

export function TelegramMediaTile({ item, index, client }: { item: PersonalAlbumItem; index: number; client: TelegramClient | null }) {
  const { t } = useTranslation("personal");
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [videoLoading, setVideoLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [videoUnavailable, setVideoUnavailable] = useState(false);
  const telegramUrl = nativeTelegramUrl(item.nativeTelegramUrl);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(Boolean(entry?.isIntersecting));
      if (entry?.isIntersecting) setHasEntered(true);
      if (!entry?.isIntersecting) videoRef.current?.pause();
    }, { rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!client || !hasEntered || !item.telegramChatId || !item.telegramMessageId) return;
    let canceled = false;
    let url: string | null = null;
    setThumbnail(null);
    setLoading(true);
    setFailed(false);
    void downloadTelegramThumbnail(client, item).then((blob) => {
      if (!blob) throw new Error("Thumbnail unavailable");
      url = URL.createObjectURL(blob);
      if (canceled) URL.revokeObjectURL(url);
      else setThumbnail(url);
    }).catch(() => { if (!canceled) setFailed(true); }).finally(() => { if (!canceled) setLoading(false); });
    return () => {
      canceled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [client, item, hasEntered]);

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);
  useEffect(() => {
    if (!client) {
      setThumbnail(null);
      setVideoUrl(null);
    }
  }, [client]);

  async function playVideo() {
    if (!client || videoLoading) return;
    setVideoLoading(true);
    setVideoUnavailable(false);
    try {
      const blob = await downloadTelegramShortVideo(client, item);
      if (!blob) { setVideoUnavailable(true); return; }
      setVideoUrl(URL.createObjectURL(blob));
    } catch {
      setVideoUnavailable(true);
    } finally {
      setVideoLoading(false);
    }
  }

  return <article ref={containerRef} className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="relative grid aspect-[4/3] place-items-center bg-muted/40 text-muted-foreground">
      {videoUrl ? <video ref={videoRef} src={videoUrl} controls muted playsInline autoPlay className="h-full w-full object-contain" aria-label={item.caption || t("itemNumber", { count: index + 1 })} /> : thumbnail ? <img src={thumbnail} alt={item.caption || t("itemNumber", { count: index + 1 })} loading="lazy" className="h-full w-full object-cover" /> : loading ? <Loader2 className="size-8 animate-spin motion-reduce:animate-none" aria-label={t("loading")} /> : item.kind === "video" ? <Video className="size-9" /> : <ImageOff className="size-9" />}
      {item.kind === "video" && !videoUrl && client && visible && <Button type="button" size="icon-lg" onClick={() => void playVideo()} disabled={videoLoading} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/80 text-white hover:bg-black/90" aria-label={t("playShortVideo")}>{videoLoading ? <Loader2 className="animate-spin" /> : <Play />}</Button>}
    </div>
    <div className="space-y-2 p-3">
      <p className="line-clamp-2 font-medium">{item.caption || t("itemNumber", { count: index + 1 })}</p>
      <p className="text-xs text-muted-foreground">{item.kind === "video" ? t("video") : t("photo")}</p>
      {failed && <p role="status" className="text-xs text-muted-foreground">{t("telegramThumbnailFailed")}</p>}
      {videoUnavailable && <p role="status" className="text-xs text-muted-foreground">{t("telegramVideoFallback")}</p>}
      {telegramUrl ? <a className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline" href={telegramUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />{t("openTelegram")}</a> : <p className="text-xs text-muted-foreground">{t("noTelegramLink")}</p>}
    </div>
  </article>;
}
