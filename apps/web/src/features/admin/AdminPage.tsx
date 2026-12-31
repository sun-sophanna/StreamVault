import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, RefreshCw } from "lucide-react";
import { PageHeader } from "../../components/admin/PageHeader";
import { StatCard } from "../../components/admin/StatCard";
import { StatusBadge } from "../../components/admin/StatusBadge";
import { FileThumbnail } from "../../components/admin/FileThumbnail";
import { EmptyState } from "../../components/admin/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "../../components/ui/chart";
import { Skeleton } from "../../components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import { useAdminDashboard, useSystemHealth } from "./api/workspaceHooks";

export function AdminPage() {
  const { t, i18n } = useTranslation("admin");
  const dashboard = useAdminDashboard();
  const health = useSystemHealth();
  const data = dashboard.data;
  const locale = i18n.language.startsWith("en") ? "en-US" : "km-KH";
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const compact = (value: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  const channels = useMemo(
    () =>
      (data?.channels ?? []).map((channel) => ({
        ...channel,
        usedMb: Number(channel.usedBytes) / 1024 / 1024,
      })),
    [data?.channels],
  );
  const storageMb = channels.reduce((sum, channel) => sum + channel.usedMb, 0);
  const storageValue =
    storageMb >= 1024
      ? `${compact(storageMb / 1024)} ${t("dashboard.gb")}`
      : `${compact(storageMb)} ${t("dashboard.mb")}`;
  const plays = (data?.plays ?? []).map((point) => ({
    ...point,
    label: new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
    }).format(new Date(`${point.day}T00:00:00`)),
  }));
  const checks = health.data?.checks ?? {};
  const checkLabel = (name: string) =>
    name === "database" || name === "redis" || name === "telegram"
      ? t(`system.${name}`)
      : name;

  if (dashboard.isError && !data) {
    return (
      <main className="sv-admin-dashboard space-y-6">
        <PageHeader
          title={t("dashboard.title")}
          description={t("dashboard.subtitle")}
        />
        <Alert role="alert">
          <AlertCircle className="size-4" />
          <AlertTitle>{t("dashboard.error")}</AlertTitle>
          <AlertDescription>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void dashboard.refetch()}
            >
              {t("files.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  return (
    <main className="sv-admin-dashboard space-y-6">
      <PageHeader
        title={t("dashboard.title")}
        description={t("dashboard.subtitle")}
        actions={
          <Button
            variant="outline"
            onClick={() => {
              void dashboard.refetch();
              void health.refetch();
            }}
          >
            <RefreshCw className="size-4" />
            {t("files.retry")}
          </Button>
        }
      />
      {dashboard.isError && (
        <Alert role="alert">
          <AlertCircle className="size-4" />
          <AlertTitle>{t("dashboard.error")}</AlertTitle>
          <AlertDescription>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void dashboard.refetch()}
            >
              {t("files.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <section
        aria-label={t("dashboard.title")}
        className="sv-dashboard-stats grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {dashboard.isPending ? (
          Array.from({ length: 4 }, (_, index) => (
            <Card key={index}>
              <CardContent className="space-y-3 pt-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-20" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <StatCard
              label={t("dashboard.titles")}
              value={data?.totals.titles ?? 0}
            />
            <StatCard
              label={t("dashboard.files")}
              value={data?.totals.files ?? 0}
            />
            <StatCard label={t("dashboard.storageUsed")} value={storageValue} />
            <StatCard
              label={t("dashboard.plays")}
              value={data?.totals.plays ?? 0}
              sparkline={plays.map((point) => point.count)}
            />
          </>
        )}
      </section>
      <div className="sv-dashboard-panels sv-dashboard-charts grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.playChart")}</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.isPending ? (
              <Skeleton className="h-64 w-full" />
            ) : plays.length ? (
              <ChartContainer
                className="h-64 w-full"
                config={{
                  count: {
                    label: t("dashboard.plays"),
                    color: "var(--chart-1)",
                  },
                }}
              >
                <AreaChart data={plays} margin={{ left: 4, right: 4 }}>
                  <defs>
                    <linearGradient
                      id="dashboard-plays"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="var(--color-count)"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="100%"
                        stopColor="var(--color-count)"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={20}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={32}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="var(--color-count)"
                    fill="url(#dashboard-plays)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ChartContainer>
            ) : (
              <EmptyState title={t("workspace.empty")} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.storageChart")}</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.isPending ? (
              <Skeleton className="h-64 w-full" />
            ) : channels.length ? (
              <ChartContainer
                className="h-64 w-full"
                config={{
                  usedMb: {
                    label: t("dashboard.storageUsed"),
                    color: "var(--chart-1)",
                  },
                }}
              >
                <BarChart
                  data={channels}
                  layout="vertical"
                  margin={{ left: 4, right: 12 }}
                >
                  <CartesianGrid horizontal={false} stroke="var(--border)" />
                  <XAxis type="number" tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="title"
                    tickLine={false}
                    axisLine={false}
                    width={100}
                    tickFormatter={(value: string) =>
                      value.length > 14 ? `${value.slice(0, 13)}…` : value
                    }
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="usedMb" fill="var(--color-usedMb)" radius={4} />
                </BarChart>
              </ChartContainer>
            ) : (
              <EmptyState title={t("dashboard.noChannels")} />
            )}
          </CardContent>
        </Card>
      </div>
      <div className="sv-dashboard-panels sv-dashboard-content grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.topTitles")}</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.isPending ? (
              <Skeleton className="h-48 w-full" />
            ) : data?.topTitles.length ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>{t("dashboard.titleColumn")}</TableHead>
                      <TableHead className="text-right">
                        {t("dashboard.plays")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.topTitles.slice(0, 10).map((item, index) => (
                      <TableRow key={item.id}>
                        <TableCell>{number(index + 1)}</TableCell>
                        <TableCell>
                          <Link
                            to={`/admin/media/${item.id}`}
                            className="font-medium hover:underline"
                          >
                            {item.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {number(item.plays)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState title={t("workspace.empty")} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.recentUploads")}</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.isPending ? (
              <Skeleton className="h-48 w-full" />
            ) : data?.recentUploads.length ? (
              <ul className="divide-y">
                {data.recentUploads.map((file) => (
                  <li key={file.id} className="flex items-center gap-3 py-3">
                    <FileThumbnail name={file.name} kind="file" />
                    <Link
                      to={`/admin/library?file=${file.id}`}
                      className="min-w-0 flex-1 truncate font-medium hover:underline"
                    >
                      {file.name}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: "medium",
                      }).format(new Date(file.createdAt))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t("workspace.empty")} />
            )}
          </CardContent>
        </Card>
      </div>
      <div className="sv-dashboard-panels sv-dashboard-status grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.failedJobs")}</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.isPending ? (
              <Skeleton className="h-32 w-full" />
            ) : data?.failedJobs.length ? (
              <ul className="space-y-3">
                {data.failedJobs.slice(0, 10).map((job) => (
                  <li
                    key={job.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="min-w-0 truncate">{job.name}</span>
                    <StatusBadge status="failed" />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t("dashboard.noFailures")} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.health")}</CardTitle>
          </CardHeader>
          <CardContent>
            {health.isPending ? (
              <Skeleton className="h-32 w-full" />
            ) : health.isError ? (
              <p role="alert" className="text-destructive">
                {t("dashboard.unavailable")}
              </p>
            ) : (
              <ul className="space-y-3">
                {Object.entries(checks).map(([name, state]) => (
                  <li
                    key={name}
                    className="flex items-center justify-between gap-3"
                  >
                    <span>{checkLabel(name)}</span>
                    <StatusBadge
                      status={state === "up" ? "active" : "failed"}
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
