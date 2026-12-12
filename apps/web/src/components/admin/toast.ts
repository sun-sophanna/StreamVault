import { toast } from "sonner";
import i18n from "../../i18n";
export const adminToast = {
  success: (message?: string) =>
    toast.success(message ?? i18n.t("shell.actionDone", { ns: "admin" })),
  error: (message?: string) =>
    toast.error(message ?? i18n.t("shell.actionFailed", { ns: "admin" })),
  info: (message: string) => toast.info(message),
  promise: toast.promise,
  dismiss: toast.dismiss,
};
