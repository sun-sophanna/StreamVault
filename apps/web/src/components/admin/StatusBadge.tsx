import { useTranslation } from "react-i18next";
import { Badge } from "../ui/badge";

export type Status =
  "active" | "pending" | "success" | "failed" | "disabled" | "processing" | "suspended" | "banned";
const styles: Record<Status, string> = {
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  failed: "bg-red-500/15 text-red-700 dark:text-red-300",
  disabled: "bg-muted text-muted-foreground",
  processing: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  suspended: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  banned: "bg-red-500/15 text-red-700 dark:text-red-300",
};
export function StatusBadge({ status }: { status: Status }) {
  const { t } = useTranslation("admin");
  return (
    <Badge className={styles[status]}>
      {t(`adminComponents.status.${status}`)}
    </Badge>
  );
}
