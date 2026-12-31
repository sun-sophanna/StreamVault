import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthProvider";
import { api } from "../../lib/apiClient";
import { useQueryClient } from "@tanstack/react-query";
import { meQueryKey } from "./api/useMeQuery";

declare global {
  interface Window { StreamVaultTelegramAuth?: (user: Record<string, string | number>) => void }
}

export function TelegramLoginWidget({ mode = "login", onSuccess, onError }: {
  mode?: "login" | "link"; onSuccess?: () => void; onError?: () => void;
}) {
  const username = import.meta.env.VITE_TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  const { t } = useTranslation("auth");
  const { loginTelegramBrowser } = useAuth();
  const client = useQueryClient();
  const slot = useRef<HTMLDivElement>(null);
  const handlers = useRef({ loginTelegramBrowser, onSuccess, onError });
  handlers.current = { loginTelegramBrowser, onSuccess, onError };
  useEffect(() => {
    if (!username || !slot.current) return;
    window.StreamVaultTelegramAuth = (user) => {
      const data = new URLSearchParams(Object.entries(user).map(([key, value]) => [key, String(value)])).toString();
      const action = mode === "link" ? api.post("/auth/telegram/browser/link", { data }).then(async () => { await client.invalidateQueries({ queryKey: meQueryKey }); }) : handlers.current.loginTelegramBrowser(data);
      void action.then(() => handlers.current.onSuccess?.()).catch(() => handlers.current.onError?.());
    };
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.dataset.telegramLogin = username;
    script.dataset.size = "large";
    script.dataset.onauth = "StreamVaultTelegramAuth(user)";
    script.dataset.requestAccess = "write";
    slot.current.append(script);
    return () => { script.remove(); delete window.StreamVaultTelegramAuth; };
  }, [username, mode, client]);
  if (!username) return null;
  return <div aria-label={t("login.telegram")} ref={slot} className="flex justify-center" />;
}
