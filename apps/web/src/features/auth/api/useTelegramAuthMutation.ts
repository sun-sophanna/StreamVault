import { useMutation } from "@tanstack/react-query";
import { telegram, telegramBrowser } from "./authApi";

export const useTelegramAuthMutation = () => useMutation({ mutationFn: telegram });
export const useTelegramBrowserAuthMutation = () => useMutation({ mutationFn: telegramBrowser });
