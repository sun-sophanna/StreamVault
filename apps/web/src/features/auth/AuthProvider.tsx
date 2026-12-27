import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  authExpiredEvent,
  clearTokens,
  getTokens,
  setTokens,
} from "../../lib/authStorage";
import { useLoginMutation } from "./api/useLoginMutation";
import { useLogoutMutation } from "./api/useLogoutMutation";
import { meQueryKey, useMeQuery } from "./api/useMeQuery";
import { useRegisterMutation } from "./api/useRegisterMutation";
import type { AuthUser, LoginInput, RegisterInput } from "./authTypes";
import { usePlatform } from "../../platform";
import { useTelegramAuthMutation, useTelegramBrowserAuthMutation } from "./api/useTelegramAuthMutation";

interface AuthContextValue {
  user: AuthUser | null;
  status: "loading" | "authenticated" | "anonymous";
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  loginTelegramBrowser: (data: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const platform = usePlatform();
  const [hasSession, setHasSession] = useState(() => getTokens() !== null);
  const [telegramPending, setTelegramPending] = useState(platform.isMiniApp && Boolean(platform.initData));
  const telegramStarted = useRef(false);
  const queryClient = useQueryClient();
  const meQuery = useMeQuery(hasSession);
  const loginMutation = useLoginMutation();
  const registerMutation = useRegisterMutation();
  const logoutMutation = useLogoutMutation();
  const telegramMutation = useTelegramAuthMutation();
  const browserTelegramMutation = useTelegramBrowserAuthMutation();

  useEffect(() => {
    if (!platform.isMiniApp || !platform.initData || telegramStarted.current) return;
    telegramStarted.current = true;
    void telegramMutation.mutateAsync(platform.initData).then((result) => {
      setTokens(result);
      queryClient.setQueryData(meQueryKey, result.user);
      setHasSession(true);
    }).catch(() => { clearTokens(); setHasSession(false); }).finally(() => setTelegramPending(false));
  }, [platform, telegramMutation, queryClient]);

  useEffect(() => {
    if (!hasSession || !meQuery.isError) return;
    clearTokens();
    setHasSession(false);
    queryClient.removeQueries({ queryKey: meQueryKey });
  }, [hasSession, meQuery.isError, queryClient]);

  useEffect(() => {
    const expire = () => {
      clearTokens();
      setHasSession(false);
      queryClient.removeQueries({ queryKey: meQueryKey });
    };
    window.addEventListener(authExpiredEvent, expire);
    return () => window.removeEventListener(authExpiredEvent, expire);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => {
    const finishLogin = (user: AuthUser) => {
      queryClient.setQueryData(meQueryKey, user);
      void queryClient.invalidateQueries({ queryKey: meQueryKey });
      setHasSession(true);
      return user;
    };
    return {
      user: hasSession ? (meQuery.data ?? null) : null,
      status: telegramPending ? "loading" : !hasSession
        ? telegramPending ? "loading" : "anonymous"
        : meQuery.isPending
          ? "loading"
          : meQuery.data
            ? "authenticated"
            : "anonymous",
      login: async (input) => {
        const result = await loginMutation.mutateAsync(input);
        setTokens(result);
        return finishLogin(result.user);
      },
      register: async (input) => {
        const result = await registerMutation.mutateAsync(input);
        setTokens(result);
        return finishLogin(result.user);
      },
      loginTelegramBrowser: async (data) => {
        const result = await browserTelegramMutation.mutateAsync(data);
        setTokens(result);
        return finishLogin(result.user);
      },
      logout: async () => {
        await logoutMutation.mutateAsync().catch(() => undefined);
        clearTokens();
        queryClient.removeQueries({ queryKey: meQueryKey });
        setHasSession(false);
      },
    };
  }, [
    hasSession,
    loginMutation,
    logoutMutation,
    meQuery.data,
    meQuery.isPending,
    queryClient,
    registerMutation,
    browserTelegramMutation,
    telegramPending,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider is missing");
  return value;
}
