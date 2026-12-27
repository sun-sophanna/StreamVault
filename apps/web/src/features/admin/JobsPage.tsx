import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { StatusBadge, type Status } from "../../components/admin/StatusBadge";
import { adminToast } from "../../components/admin/toast";
import { Button } from "../../components/ui/button";
import { DatePicker } from "../../components/ui/date-picker";
import { Progress } from "../../components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { openQueueBoard, useJob, useJobAction, useJobs, type JobRecord } from "./api/jobsApi";
import { rememberStartedJob } from "./api/startedJobs";

const badgeStatus = (status: string): Status => status === "completed" ? "success" : status === "failed" ? "failed" :
  status === "active" ? "processing" : status === "canceled" ? "disabled" : "pending";
const jobStatuses = ["all", "waiting", "active", "delayed", "completed", "failed", "canceled"] as const;

export function JobsPage() {
  const { t, i18n } = useTranslation("admin");
  const [queue, setQueue] = useState("");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const jobs = useJobs({ queue: queue || undefined, status: status === "all" ? undefined : status,
    from: from ? `${from}T00:00:00.000Z` : undefined, to: to ? `${to}T23:59:59.999Z` : undefined, page });
  const detail = useJob(selectedId);
  const retry = useJobAction("retry");
  const cancel = useJobAction("cancel");
  const locale = i18n.language.startsWith("km") ? "km-KH" : "en-US";
  const date = (value: string | null) => value ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";
  const statusLabel = (value: string) => jobStatuses.includes(value as typeof jobStatuses[number])
    ? t(`jobsManage.status.${value as typeof jobStatuses[number]}`) : value;
  const columns = useMemo<ColumnDef<JobRecord>[]>(() => [
    { accessorKey: "type", header: t("jobsManage.type"), cell: ({ row }) => <span className="font-medium">{row.original.type}</span> },
    { accessorKey: "queue", header: t("jobsManage.queue"), cell: ({ row }) => <span className="block max-w-48 truncate" title={row.original.queue}>{row.original.queue.replace(/-[a-f0-9]{16}$/, "")}</span> },
    { accessorKey: "status", header: t("users.status"), cell: ({ row }) => <StatusBadge status={badgeStatus(row.original.status)} /> },
    { accessorKey: "progress", header: t("jobsManage.progress"), cell: ({ row }) => <div className="flex min-w-28 items-center gap-2"><Progress value={row.original.progress} className="h-2" /><span className="text-xs tabular-nums">{row.original.progress}%</span></div> },
    { accessorKey: "createdAt", header: t("jobsManage.created"), cell: ({ row }) => date(row.original.createdAt) },
  ], [t, locale]);
  const current = detail.data ?? jobs.data?.items.find((job) => job.id === selectedId);
  const act = async (kind: "retry" | "cancel", id: string) => {
    try {
      if (kind === "retry") { await retry.mutateAsync(id); rememberStartedJob("admin", id); }
      else await cancel.mutateAsync(id);
      adminToast.success();
    } catch { adminToast.error(); }
  };
  return <main className="space-y-5">
    <PageHeader title={t("adminLayout.nav.jobs")} description={t("jobsManage.description")}
      actions={<Button variant="outline" onClick={() => void openQueueBoard().catch(() => adminToast.error())}>{t("jobsManage.queueBoard")}</Button>} />
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1 text-sm"><span>{t("jobsManage.queue")}</span><Select value={queue || "all"} onValueChange={(value) => { setQueue(value === "all" ? "" : value ?? ""); setPage(1); }}><SelectTrigger className="w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t("jobsManage.allQueues")}</SelectItem>{jobs.data?.queues.map((name) => <SelectItem key={name} value={name}>{name.replace(/-[a-f0-9]{16}$/, "")}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1 text-sm"><span>{t("users.status")}</span><Select value={status} onValueChange={(value) => { setStatus(value ?? "all"); setPage(1); }}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent>{jobStatuses.map((value) => <SelectItem key={value} value={value}>{t(`jobsManage.status.${value}`)}</SelectItem>)}</SelectContent></Select></div>
      <div className="w-40 space-y-1 text-sm"><span>{t("jobsManage.from")}</span><DatePicker label={t("jobsManage.from")} value={from} onChange={(value) => { setFrom(value); setPage(1); }} /></div>
      <div className="w-40 space-y-1 text-sm"><span>{t("jobsManage.to")}</span><DatePicker label={t("jobsManage.to")} value={to} onChange={(value) => { setTo(value); setPage(1); }} /></div>
    </div>
    <DataTable data={jobs.data?.items ?? []} columns={columns} loading={jobs.isPending} error={jobs.isError} onRetry={() => void jobs.refetch()}
      onRowClick={(job) => setSelectedId(job.id)} showSearch={false} showPagination={false} emptyTitle={t("jobsManage.empty")} />
    <div className="flex items-center justify-end gap-3 text-sm text-muted-foreground">
      <span>{t("jobsManage.page", { page, total: Math.max(1, Math.ceil((jobs.data?.total ?? 0) / 20)) })}</span>
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("jobsManage.previous")}</Button>
      <Button variant="outline" size="sm" disabled={page * 20 >= (jobs.data?.total ?? 0)} onClick={() => setPage(page + 1)}>{t("jobsManage.next")}</Button>
    </div>
    <Sheet open={Boolean(selectedId)} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
      <SheetContent className="w-full max-w-xl overflow-y-auto p-5" showCloseButton>
        <SheetHeader className="p-0"><SheetTitle>{current?.type ?? t("adminLayout.nav.jobs")}</SheetTitle><SheetDescription>{current?.bullJobId}</SheetDescription></SheetHeader>
        {current && <div className="mt-6 space-y-5 text-sm">
          <div className="flex items-center gap-3"><StatusBadge status={badgeStatus(current.status)} /><span>{statusLabel(current.status)}</span></div>
          <div><div className="mb-2 flex justify-between"><span>{t("jobsManage.progress")}</span><span>{current.progress}%</span></div><Progress value={current.progress} /></div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3"><dt>{t("jobsManage.queue")}</dt><dd className="break-all">{current.queue}</dd><dt>{t("jobsManage.target")}</dt><dd className="break-all">{current.targetId ?? "—"}</dd><dt>{t("jobsManage.attempts")}</dt><dd>{current.attempts}</dd><dt>{t("jobsManage.created")}</dt><dd>{date(current.createdAt)}</dd><dt>{t("jobsManage.started")}</dt><dd>{date(current.startedAt)}</dd><dt>{t("jobsManage.finishedAt")}</dt><dd>{date(current.finishedAt)}</dd></dl>
          {current.error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3"><h3 className="font-medium text-destructive">{t("jobsManage.error")}</h3><p className="mt-1 break-words">{current.error}</p></div>}
          <div className="flex gap-2">{current.status === "failed" && <Button disabled={retry.isPending} onClick={() => void act("retry", current.id)}>{t("jobsManage.retry")}</Button>}{["waiting", "delayed"].includes(current.status) && <Button variant="destructive" disabled={cancel.isPending} onClick={() => void act("cancel", current.id)}>{t("jobsManage.cancel")}</Button>}</div>
        </div>}
      </SheetContent>
    </Sheet>
  </main>;
}
