import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

export function StatCard({
  label,
  value,
  trend,
  sparkline = [],
}: {
  label: string;
  value: string | number;
  trend?: number;
  sparkline?: number[];
}) {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en") ? "en-US" : "km-KH";
  const numbers = sparkline.filter(Number.isFinite);
  const low = Math.min(...numbers, 0);
  const high = Math.max(...numbers, 1);
  const points = numbers
    .map(
      (point, index) =>
        `${(index / Math.max(numbers.length - 1, 1)) * 100},${32 - ((point - low) / (high - low || 1)) * 28}`,
    )
    .join(" ");
  return (
    <Card>
      <CardHeader className="pb-1">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-2xl font-semibold tabular-nums">
              {typeof value === "number"
                ? new Intl.NumberFormat(locale).format(value)
                : value}
            </div>
            {trend !== undefined && (
              <p
                className={`mt-1 inline-flex items-center gap-1 text-xs ${trend >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
              >
                {trend >= 0 ? (
                  <ArrowUpRight className="size-4" />
                ) : (
                  <ArrowDownRight className="size-4" />
                )}
                {new Intl.NumberFormat(locale, {
                  maximumFractionDigits: 1,
                }).format(Math.abs(trend))}
                %{" "}
                <span className="sr-only">
                  {t(
                    trend >= 0
                      ? "adminComponents.increase"
                      : "adminComponents.decrease",
                  )}
                </span>
              </p>
            )}
          </div>
          {numbers.length > 1 && (
            <svg
              viewBox="0 0 100 36"
              role="img"
              aria-label={t("adminComponents.trendChart", { label })}
              className="h-10 w-24 shrink-0"
            >
              <polyline
                points={points}
                fill="none"
                stroke="var(--sv-accent)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
