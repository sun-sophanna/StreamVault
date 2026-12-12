import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ImageIcon, Video } from "lucide-react";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { EmptyState } from "../../components/admin/EmptyState";
import { FileThumbnail } from "../../components/admin/FileThumbnail";
import { FormSection } from "../../components/admin/FormSection";
import { PageHeader } from "../../components/admin/PageHeader";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Progress } from "../../components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { formatDate, formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import {
  useDeleteFileMutation,
  useFoldersQuery,
  useImportJobQuery,
  useInboxQuery,
  useLinkCodeMutation,
  useLinkStatusQuery,
  useMoveFileMutation,
  useScanQuery,
  useStartImportMutation,
  useThumbnailQuery,
} from "./api/hooks";
import type { ScanItem, ScanParams } from "./api/importApi";

const languageOf = (language: string): SupportedLanguage =>
  language.startsWith("en") ? "en" : "km";
const sizeOf = (
  bytes: number,
  language: SupportedLanguage,
  units: { gb: string; mb: string; kb: string },
) => {
  const scale =
    bytes >= 1024 ** 3 ? 1024 ** 3 : bytes >= 1024 ** 2 ? 1024 ** 2 : 1024;
  const unit =
    scale === 1024 ** 3 ? units.gb : scale === 1024 ** 2 ? units.mb : units.kb;
  return `${formatNumber(Math.round((bytes / scale) * 10) / 10, language)} ${unit}`;
};

function ScanThumbnail({ source, item }: { source: string; item: ScanItem }) {
  const { data } = useThumbnailQuery(source, item.messageId);
  return (
    <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg bg-muted">
      {data ? (
        <img
          src={data}
          alt={item.fileName}
          className="size-full object-cover"
        />
      ) : item.type === "video" ? (
        <Video className="size-8 text-muted-foreground" aria-hidden="true" />
      ) : (
        <ImageIcon
          className="size-8 text-muted-foreground"
          aria-hidden="true"
        />
      )}
    </div>
  );
}

function JobRow({ id }: { id: string }) {
  const { t, i18n } = useTranslation("admin");
  const job = useImportJobQuery(id);
  const progress =
    typeof job.data?.progress === "object"
      ? job.data.progress
      : job.data?.result;
  const percent = progress?.total
    ? Math.round((progress.processed / progress.total) * 100)
    : 0;
  const statusKey =
    job.data?.status === "active"
      ? "import.statusActive"
      : job.data?.status === "completed"
        ? "import.statusCompleted"
        : job.data?.status === "failed"
          ? "import.statusFailed"
          : job.data?.status === "delayed"
            ? "import.statusDelayed"
            : "import.statusWaiting";
  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex justify-between gap-4">
          <span className="font-semibold">
            {t("import.job")} {id.slice(0, 8)}
          </span>
          <Badge variant="secondary">{t(statusKey)}</Badge>
        </div>
        <Progress value={percent} aria-label={t("import.job")} />
        {progress && (
          <p className="text-sm text-muted-foreground">
            {t("import.jobCounts", {
              processed: formatNumber(
                progress.processed,
                languageOf(i18n.language),
              ),
              total: formatNumber(progress.total, languageOf(i18n.language)),
              imported: formatNumber(
                progress.imported,
                languageOf(i18n.language),
              ),
              skipped: formatNumber(
                progress.skipped,
                languageOf(i18n.language),
              ),
            })}
          </p>
        )}
        {job.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t("import.jobError")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ConnectTab() {
  const { t, i18n } = useTranslation("admin");
  const status = useLinkStatusQuery();
  const code = useLinkCodeMutation();
  const [copied, setCopied] = useState(false);
  const command = code.data ? `/link ${code.data.code}` : "";
  const botName = import.meta.env.VITE_TELEGRAM_BOT_USERNAME as
    string | undefined;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <Card>
        <CardHeader>
          <CardTitle>{t("import.connectTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("import.connectBody")}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <span
              className={`size-2.5 rounded-full ${status.data?.linked ? "bg-emerald-500" : "bg-muted-foreground"}`}
              aria-hidden="true"
            />
            {status.data?.linked ? t("import.linked") : t("import.notLinked")}
          </div>
          {status.data?.linkedAt && (
            <p className="text-sm text-muted-foreground">
              {formatDate(
                new Date(status.data.linkedAt),
                languageOf(i18n.language),
              )}
            </p>
          )}
          <Button disabled={code.isPending} onClick={() => code.mutate()}>
            {t("import.createCode")}
          </Button>
          {code.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t("import.codeError")}
            </p>
          )}
          {code.data && (
            <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
              <p className="text-sm">{t("import.sendCommand")}</p>
              <div className="flex flex-wrap items-center gap-3">
                <code className="rounded-lg bg-muted px-3 py-2 text-base">
                  {command}
                </code>
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(command)
                      .then(() => setCopied(true));
                  }}
                >
                  {copied ? t("import.copied") : t("import.copy")}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("import.codeExpires", {
                  date: formatDate(
                    new Date(code.data.expiresAt),
                    languageOf(i18n.language),
                  ),
                })}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("import.howToForward")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("import.forwardHelp")}
          </p>
          {botName && (
            <a
              className="text-primary underline"
              href={`https://t.me/${botName.replace(/^@/, "")}`}
              target="_blank"
              rel="noreferrer"
            >
              @{botName.replace(/^@/, "")}
            </a>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ScanTab() {
  const { t, i18n } = useTranslation("admin");
  const language = languageOf(i18n.language);
  const units = {
    gb: t("files.unitGb"),
    mb: t("files.unitMb"),
    kb: t("files.unitKb"),
  };
  const [source, setSource] = useState("");
  const [type, setType] = useState<"" | "video" | "image">("");
  const [minSize, setMinSize] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [params, setParams] = useState<ScanParams | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [folderId, setFolderId] = useState("");
  const [mode, setMode] = useState<"copy" | "reference">("copy");
  const [jobs, setJobs] = useState<string[]>([]);
  const scan = useScanQuery(params);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !scan.hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !scan.isFetchingNextPage)
          void scan.fetchNextPage();
      },
      { rootMargin: "300px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [scan.hasNextPage, scan.isFetchingNextPage, scan.fetchNextPage]);
  const folders = useFoldersQuery();
  const start = useStartImportMutation();
  const items = scan.data?.pages.flatMap((page) => page.items) ?? [];
  const pageItems = scan.data?.pages.at(-1)?.items ?? [];
  const available = items.filter((item) => !item.alreadyImported);
  const selectedSet = new Set(selected);
  const toggle = (id: number) =>
    setSelected((old) =>
      old.includes(id) ? old.filter((item) => item !== id) : [...old, id],
    );
  const runScan = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!source.trim()) return;
    setSelected([]);
    setParams({
      source: source.trim(),
      type: type || undefined,
      minSize: minSize ? Math.round(Number(minSize) * 1024 * 1024) : undefined,
      fromDate: fromDate ? `${fromDate}T00:00:00Z` : undefined,
      toDate: toDate ? `${toDate}T23:59:59Z` : undefined,
    });
  };
  return (
    <div className="space-y-6">
      <form onSubmit={runScan}>
        <FormSection
          title={t("import.scanTitle")}
          description={t("import.scanBody")}
          actions={
            <Button type="submit" disabled={scan.isFetching}>
              {t("import.scan")}
            </Button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="space-y-2 xl:col-span-2">
              <Label htmlFor="import-source">{t("import.channel")}</Label>
              <Input
                id="import-source"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                placeholder={t("import.channelPlaceholder")}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="import-type">{t("import.type")}</Label>
              <Select
                value={type || "all"}
                onValueChange={(value) =>
                  setType(value === "video" || value === "image" ? value : "")
                }
              >
                <SelectTrigger id="import-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("import.allTypes")}</SelectItem>
                  <SelectItem value="video">{t("import.video")}</SelectItem>
                  <SelectItem value="image">{t("import.image")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="import-min-size">{t("import.minSize")}</Label>
              <Input
                id="import-min-size"
                type="number"
                min="0"
                value={minSize}
                onChange={(event) => setMinSize(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="import-from-date">{t("import.fromDate")}</Label>
              <Input
                id="import-from-date"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="import-to-date">{t("import.toDate")}</Label>
              <Input
                id="import-to-date"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
          </div>
        </FormSection>
      </form>
      {scan.isError && (
        <Alert role="alert">
          <AlertDescription>{t("import.scanError")}</AlertDescription>
        </Alert>
      )}
      {params && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{t("import.results")}</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelected(available.map((item) => item.messageId))
                }
              >
                {t("import.selectAll")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelected((old) => [
                    ...new Set([
                      ...old,
                      ...pageItems
                        .filter((item) => !item.alreadyImported)
                        .map((item) => item.messageId),
                    ]),
                  ])
                }
              >
                {t("import.selectPage")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                {t("import.clear")}
              </Button>
            </div>
          </div>
          {scan.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-56" />
              ))}
            </div>
          ) : !items.length ? (
            <EmptyState title={t("import.noResults")} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {items.map((item) => (
                <Card
                  key={item.messageId}
                  className="cursor-pointer"
                  onClick={() => {
                    if (!item.alreadyImported) toggle(item.messageId);
                  }}
                >
                  <CardContent className="space-y-3 pt-4">
                    <ScanThumbnail source={params.source} item={item} />
                    <div className="flex items-start gap-3">
                      <Checkbox
                        aria-label={item.fileName}
                        disabled={item.alreadyImported}
                        checked={selectedSet.has(item.messageId)}
                        onCheckedChange={() => toggle(item.messageId)}
                        onClick={(event) => event.stopPropagation()}
                      />
                      <div className="min-w-0">
                        <p
                          className="break-words font-medium"
                          title={item.fileName}
                        >
                          {item.fileName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {sizeOf(item.size, language, units)}
                          {item.durationSec
                            ? ` · ${t("import.duration", { seconds: formatNumber(item.durationSec, language) })}`
                            : ""}
                        </p>
                        {item.alreadyImported && (
                          <Badge variant="secondary" className="mt-2">
                            {t("import.alreadyImported")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          {scan.hasNextPage && (
            <div ref={loadMoreRef}>
              <Button
                variant="outline"
                disabled={scan.isFetchingNextPage}
                onClick={() => void scan.fetchNextPage()}
              >
                {scan.isFetchingNextPage
                  ? t("import.loading")
                  : t("import.loadMore")}
              </Button>
            </div>
          )}
        </section>
      )}
      <FormSection
        title={t("import.importPanel")}
        description={t("import.selectedCount", { count: selected.length })}
        actions={
          <Button
            disabled={!params || !selected.length || start.isPending}
            onClick={() => {
              if (!params) return;
              start.mutate(
                {
                  source: params.source,
                  messageIds: selected,
                  folderId: folderId || null,
                  mode,
                },
                {
                  onSuccess: (result) => {
                    setJobs((old) => [result.id, ...old]);
                    setSelected([]);
                  },
                },
              );
            }}
          >
            {t("import.start")}
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="import-destination">
              {t("import.destination")}
            </Label>
            <Select
              value={folderId || "root"}
              onValueChange={(value) =>
                setFolderId(value === "root" ? "" : (value ?? ""))
              }
            >
              <SelectTrigger id="import-destination">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="root">{t("import.rootFolder")}</SelectItem>
                {folders.data?.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("import.mode")}</Label>
            <ToggleGroup
              value={[mode]}
              onValueChange={(value) =>
                setMode(value.includes("reference") ? "reference" : "copy")
              }
              aria-label={t("import.mode")}
            >
              <ToggleGroupItem value="copy">{t("import.copy")}</ToggleGroupItem>
              <ToggleGroupItem value="reference">
                {t("import.reference")}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {t(mode === "copy" ? "import.copyHelp" : "import.referenceHelp")}
        </p>
        {start.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t("import.startError")}
          </p>
        )}
      </FormSection>
      {jobs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{t("import.jobs")}</h2>
          {jobs.map((id) => (
            <JobRow key={id} id={id} />
          ))}
        </section>
      )}
    </div>
  );
}

function InboxTab() {
  const { t, i18n } = useTranslation("admin");
  const language = languageOf(i18n.language);
  const units = {
    gb: t("files.unitGb"),
    mb: t("files.unitMb"),
    kb: t("files.unitKb"),
  };
  const [page, setPage] = useState(1);
  const [destinations, setDestinations] = useState<Record<string, string>>({});
  const inbox = useInboxQuery(page);
  const folders = useFoldersQuery();
  const move = useMoveFileMutation();
  const remove = useDeleteFileMutation();
  return (
    <section className="space-y-4">
      <PageHeader
        title={t("import.inboxTitle")}
        description={t("import.inboxBody")}
      />
      {inbox.isPending ? (
        <Skeleton className="h-48" />
      ) : inbox.isError ? (
        <Alert role="alert">
          <AlertDescription>{t("files.loadError")}</AlertDescription>
        </Alert>
      ) : !inbox.data?.items.length ? (
        <EmptyState title={t("import.inboxEmpty")} />
      ) : (
        inbox.data.items.map((file) => (
          <Card key={file.id}>
            <CardContent className="flex flex-wrap items-center gap-4 pt-5">
              <FileThumbnail
                fileId={file.id}
                name={file.name}
                kind={
                  file.mime.startsWith("image/")
                    ? "image"
                    : file.mime.startsWith("video/")
                      ? "video"
                      : "file"
                }
                className="size-16"
              />
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">{file.name}</p>
                <p className="text-sm text-muted-foreground">
                  {sizeOf(Number(file.size), language, units)} ·{" "}
                  {formatDate(new Date(file.createdAt), language)}
                </p>
              </div>
              <Select
                value={destinations[file.id] ?? "choose"}
                onValueChange={(value) =>
                  setDestinations((old) => ({
                    ...old,
                    [file.id]: value === "choose" ? "" : (value ?? ""),
                  }))
                }
              >
                <SelectTrigger
                  aria-label={t("import.destination")}
                  className="min-w-40"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="choose">
                    {t("import.chooseFolder")}
                  </SelectItem>
                  {folders.data
                    ?.filter((folder) => folder.name !== "Inbox")
                    .map((folder) => (
                      <SelectItem key={folder.id} value={folder.id}>
                        {folder.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                disabled={!destinations[file.id] || move.isPending}
                onClick={() =>
                  move.mutate({
                    id: file.id,
                    folderId: destinations[file.id] ?? null,
                  })
                }
              >
                {t("import.move")}
              </Button>
              <Button
                variant="outline"
                render={
                  <Link
                    to={`/admin/media/new?fileId=${encodeURIComponent(file.id)}`}
                  />
                }
              >
                {t("import.createMovie")}
              </Button>
              <ConfirmDialog
                trigger={
                  <Button variant="destructive" disabled={remove.isPending}>
                    {t("import.delete")}
                  </Button>
                }
                title={t("import.delete")}
                description={t("import.deleteConfirm")}
                destructive
                onConfirm={() => remove.mutateAsync(file.id)}
              />
            </CardContent>
          </Card>
        ))
      )}
      {inbox.data && inbox.data.pages > 1 && (
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t("import.previous")}
          </Button>
          <span>
            {formatNumber(page, language)} /{" "}
            {formatNumber(inbox.data.pages, language)}
          </span>
          <Button
            variant="outline"
            disabled={page >= inbox.data.pages}
            onClick={() => setPage(page + 1)}
          >
            {t("import.next")}
          </Button>
        </div>
      )}
    </section>
  );
}

export function ImportPage() {
  const { t } = useTranslation("admin");
  return (
    <main className="sv-admin-page space-y-6">
      <PageHeader
        title={t("import.title")}
        description={t("import.description")}
        actions={
          <Button variant="outline" render={<Link to="/admin" />}>
            {t("import.back")}
          </Button>
        }
      />
      <Tabs defaultValue="connect">
        <TabsList aria-label={t("import.tabs")}>
          <TabsTrigger value="connect">{t("import.tabConnect")}</TabsTrigger>
          <TabsTrigger value="scan">{t("import.tabScan")}</TabsTrigger>
          <TabsTrigger value="inbox">{t("import.tabInbox")}</TabsTrigger>
        </TabsList>
        <TabsContent value="connect">
          <ConnectTab />
        </TabsContent>
        <TabsContent value="scan">
          <ScanTab />
        </TabsContent>
        <TabsContent value="inbox">
          <InboxTab />
        </TabsContent>
      </Tabs>
    </main>
  );
}
