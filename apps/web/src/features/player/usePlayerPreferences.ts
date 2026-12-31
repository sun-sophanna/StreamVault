import { useCallback, useEffect, useRef, useState } from "react";
import type { CaptionPreferences, PlayerPreferences } from "@streamvault/shared";
import { useAuth } from "../auth/AuthProvider";
import { useSavePlayerPreferences } from "./api/useSavePlayerPreferences";

export const defaultCaptions: CaptionPreferences = {
  fontSize: "M", textColor: "white", background: "semi", backgroundOpacity: 70,
  fontFamily: "khmer", edge: "shadow", verticalPosition: 10, delaySeconds: 0,
};

function storageKey(userId: string | null) {
  return `streamvault:player-preferences:${userId ?? "guest"}`;
}

function localPreferences(userId: string | null): Partial<PlayerPreferences> {
  try {
    const value = window.localStorage.getItem(storageKey(userId));
    return value ? JSON.parse(value) as Partial<PlayerPreferences> : {};
  } catch { return {}; }
}

function resolvePreferences(
  quality: PlayerPreferences["quality"],
  local: Partial<PlayerPreferences>,
  profile: Partial<PlayerPreferences> | undefined,
): PlayerPreferences {
  return {
    quality: profile?.quality ?? local.quality ?? quality,
    subtitleLanguage: profile?.subtitleLanguage ?? local.subtitleLanguage ?? "off",
    captions: { ...defaultCaptions, ...local.captions, ...profile?.captions },
  };
}

export function usePlayerPreferences(defaultQuality: PlayerPreferences["quality"]) {
  const { user } = useAuth();
  const saveRemote = useSavePlayerPreferences();
  const mutateRef = useRef(saveRemote.mutate);
  mutateRef.current = saveRemote.mutate;
  const timer = useRef<number | null>(null);
  const userId = user?.id ?? null;
  const [preferences, setPreferences] = useState(() =>
    resolvePreferences(defaultQuality, localPreferences(userId), user?.playerPreferences),
  );
  useEffect(() => {
    setPreferences(resolvePreferences(defaultQuality, localPreferences(userId), user?.playerPreferences));
  }, [defaultQuality, userId]);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  const update = useCallback((next: PlayerPreferences) => {
    setPreferences(next);
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (userId) timer.current = window.setTimeout(() => mutateRef.current(next), 450);
  }, [userId]);
  return { preferences, update };
}
