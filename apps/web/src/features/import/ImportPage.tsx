import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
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

type Tab = "connect" | "scan" | "inbox";
const field =
  "w-full rounded-xl border border-white/10 bg-[#17151f] px-4 py-3 text-white outline-none focus:border-[#6d4aff]";
const button =
  "rounded-full bg-[#6d4aff] px-5 py-2.5 font-semibold text-white hover:bg-[#8062ff] disabled:cursor-not-allowed disabled:opacity-50";
const secondary =
  "rounded-full border border-white/15 px-5 py-2.5 font-semibold hover:bg-white/10 disabled:opacity-50";
const card = "rounded-2xl border border-white/10 bg-white/[0.045] p-5";

function languageOf(language: string): SupportedLanguage {
  return language.startsWith("en") ? "en" : "km";
}
function sizeOf(bytes: number, language: SupportedLanguage): string {
  const unit = bytes >= 1024 ** 3 ? "GB" : bytes >= 1024 ** 2 ? "MB" : "KB";
  const divisor = unit === "GB" ? 1024 ** 3 : unit === "MB" ? 1024 ** 2 : 1024;
  return `${formatNumber(Math.round((bytes / divisor) * 10) / 10, language)} ${unit}`;
}

function ScanThumbnail({ source, item }: { source: string; item: ScanItem }) {
  const { data } = useThumbnailQuery(source, item.messageId);
  return (
    <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl bg-[#211b35]">
      {data ? (
        <img
          src={data}
          alt={item.fileName}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-3xl text-[#a99aff]">
          {item.type === "video" ? "▶" : "▧"}
        </span>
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
    <div className={card}>
      <div className="flex justify-between gap-4">
        <span className="font-semibold">
          {t("import.job")} {id.slice(0, 8)}
        </span>
        <span className="text-[#a99aff]">{t(statusKey)}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[#6d4aff]"
          style={{ width: `${percent}%` }}
        />
      </div>
      {progress && (
        <p className="mt-2 text-sm text-zinc-400">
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
            skipped: formatNumber(progress.skipped, languageOf(i18n.language)),
          })}
        </p>
      )}
      {job.isError && (
        <p className="mt-2 text-sm text-red-300">{t("import.jobError")}</p>
      )}
    </div>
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
    <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <div className={card}>
        <h2 className="text-2xl font-semibold">{t("import.connectTitle")}</h2>
        <p className="mt-2 text-zinc-400">{t("import.connectBody")}</p>
        <div className="mt-6 flex items-center gap-3">
          <span
            className={`h-2.5 w-2.5 rounded-full ${status.data?.linked ? "bg-emerald-400" : "bg-zinc-500"}`}
          />
          <span>
            {status.data?.linked ? t("import.linked") : t("import.notLinked")}
          </span>
        </div>
        {status.data?.linkedAt && (
          <p className="mt-1 text-sm text-zinc-500">
            {formatDate(
              new Date(status.data.linkedAt),
              languageOf(i18n.language),
            )}
          </p>
        )}
        <button
          className={`${button} mt-7`}
          disabled={code.isPending}
          onClick={() => code.mutate()}
        >
          {t("import.createCode")}
        </button>
        {code.isError && (
          <p className="mt-3 text-sm text-red-300">{t("import.codeError")}</p>
        )}
        {code.data && (
          <div className="mt-6 rounded-2xl border border-[#6d4aff]/40 bg-[#6d4aff]/10 p-5">
            <p className="text-sm text-zinc-300">{t("import.sendCommand")}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <code className="rounded-xl bg-black/30 px-4 py-3 text-lg text-white">
                {command}
              </code>
              <button
                className={secondary}
                onClick={() => {
                  void navigator.clipboard
                    .writeText(command)
                    .then(() => setCopied(true));
                }}
              >
                {copied ? t("import.copied") : t("import.copy")}
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-400">
              {t("import.codeExpires", {
                date: formatDate(
                  new Date(code.data.expiresAt),
                  languageOf(i18n.language),
                ),
              })}
            </p>
          </div>
        )}
      </div>
      <div className={card}>
        <h3 className="text-lg font-semibold">{t("import.howToForward")}</h3>
        <p className="mt-3 text-zinc-400">{t("import.forwardHelp")}</p>
        {botName && (
          <a
            className="mt-5 inline-block text-[#a99aff] underline"
            href={`https://t.me/${botName.replace(/^@/, "")}`}
            target="_blank"
            rel="noreferrer"
          >
            @{botName.replace(/^@/, "")}
          </a>
        )}
      </div>
    </section>
  );
}

function ScanTab() {
  const { t, i18n } = useTranslation("admin");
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
  return (
    <div className="space-y-7">
      <form
        className={card}
        onSubmit={(event) => {
          event.preventDefault();
          if (!source.trim()) return;
          setSelected([]);
          setParams({
            source: source.trim(),
            type: type || undefined,
            minSize: minSize
              ? Math.round(Number(minSize) * 1024 * 1024)
              : undefined,
            fromDate: fromDate ? `${fromDate}T00:00:00Z` : undefined,
            toDate: toDate ? `${toDate}T23:59:59Z` : undefined,
          });
        }}
      >
        <h2 className="text-2xl font-semibold">{t("import.scanTitle")}</h2>
        <p className="mt-2 text-zinc-400">{t("import.scanBody")}</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <label className="lg:col-span-2">
            <span className="mb-1 block text-sm text-zinc-300">
              {t("import.channel")}
            </span>
            <input
              className={field}
              value={source}
              onChange={(event) => setSource(event.target.value)}
              placeholder={t("import.channelPlaceholder")}
              required
            />
          </label>
          <label>
            <span className="mb-1 block text-sm text-zinc-300">
              {t("import.type")}
            </span>
            <select
              className={field}
              value={type}
              onChange={(event) => setType(event.target.value as typeof type)}
            >
              <option value="">{t("import.allTypes")}</option>
              <option value="video">{t("import.video")}</option>
              <option value="image">{t("import.image")}</option>
            </select>
          </label>
          <label>
            <span className="mb-1 block text-sm text-zinc-300">
              {t("import.minSize")}
            </span>
            <input
              className={field}
              type="number"
              min="0"
              value={minSize}
              onChange={(event) => setMinSize(event.target.value)}
            />
          </label>
          <div className="flex items-end">
            <button className={`${button} w-full`} disabled={scan.isFetching}>
              {t("import.scan")}
            </button>
          </div>
          <label>
            <span className="mb-1 block text-sm text-zinc-300">
              {t("import.fromDate")}
            </span>
            <input
              className={field}
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            <span className="mb-1 block text-sm text-zinc-300">
              {t("import.toDate")}
            </span>
            <input
              className={field}
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
        </div>
      </form>
      {scan.isError && (
        <p className="rounded-xl border border-red-400/30 bg-red-400/10 p-4 text-red-200">
          {t("import.scanError")}
        </p>
      )}
      {params && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{t("import.results")}</h2>
            <div className="flex gap-2">
              <button
                className={secondary}
                onClick={() =>
                  setSelected(available.map((item) => item.messageId))
                }
              >
                {t("import.selectAll")}
              </button>
              <button
                className={secondary}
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
              </button>
              <button className={secondary} onClick={() => setSelected([])}>
                {t("import.clear")}
              </button>
            </div>
          </div>
          {scan.isLoading && (
            <p className="text-zinc-400">{t("import.loading")}</p>
          )}
          {!scan.isLoading && !items.length && (
            <p className="text-zinc-400">{t("import.noResults")}</p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <label key={item.messageId} className={`${card} cursor-pointer`}>
                <ScanThumbnail source={params.source} item={item} />
                <div className="mt-3 flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[#6d4aff]"
                    disabled={item.alreadyImported}
                    checked={selectedSet.has(item.messageId)}
                    onChange={() => toggle(item.messageId)}
                  />
                  <div className="min-w-0">
                    <p
                      className="break-words font-semibold"
                      title={item.fileName}
                    >
                      {item.fileName}
                    </p>
                    <p className="text-sm text-zinc-400">
                      {sizeOf(item.size, languageOf(i18n.language))}
                      {item.durationSec
                        ? ` · ${t("import.duration", { seconds: formatNumber(item.durationSec, languageOf(i18n.language)) })}`
                        : ""}
                    </p>
                    {item.alreadyImported && (
                      <span className="mt-2 inline-block rounded-full bg-[#6d4aff]/20 px-3 py-1 text-xs text-[#b6a9ff]">
                        {t("import.alreadyImported")}
                      </span>
                    )}
                  </div>
                </div>
              </label>
            ))}
          </div>
          {scan.hasNextPage && (
            <div ref={loadMoreRef}>
              <button
                className={`${secondary} mt-5`}
                disabled={scan.isFetchingNextPage}
                onClick={() => void scan.fetchNextPage()}
              >
                {scan.isFetchingNextPage
                  ? t("import.loading")
                  : t("import.loadMore")}
              </button>
            </div>
          )}
        </section>
      )}
      <section className={card}>
        <h2 className="text-xl font-semibold">{t("import.importPanel")}</h2>
        <p className="mt-1 text-zinc-400">
          {t("import.selectedCount", { count: selected.length })}
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label>
            <span className="mb-1 block text-sm">
              {t("import.destination")}
            </span>
            <select
              className={field}
              value={folderId}
              onChange={(event) => setFolderId(event.target.value)}
            >
              <option value="">{t("import.rootFolder")}</option>
              {folders.data?.map((folder) => (
                <option value={folder.id} key={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="mb-1 block text-sm">{t("import.mode")}</span>
            <div className="flex gap-2">
              {(["copy", "reference"] as const).map((value) => (
                <button
                  key={value}
                  className={mode === value ? button : secondary}
                  onClick={() => setMode(value)}
                >
                  {t(`import.${value}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-zinc-400">
          {t(mode === "copy" ? "import.copyHelp" : "import.referenceHelp")}
        </p>
        <button
          className={`${button} mt-5`}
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
        </button>
        {start.isError && (
          <p className="mt-2 text-red-300">{t("import.startError")}</p>
        )}
      </section>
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
  const [page, setPage] = useState(1);
  const [destinations, setDestinations] = useState<Record<string, string>>({});
  const inbox = useInboxQuery(page);
  const folders = useFoldersQuery();
  const move = useMoveFileMutation();
  const remove = useDeleteFileMutation();
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold">{t("import.inboxTitle")}</h2>
        <p className="text-zinc-400">{t("import.inboxBody")}</p>
      </div>
      {!inbox.data?.items.length && (
        <p className={card}>{t("import.inboxEmpty")}</p>
      )}
      {inbox.data?.items.map((file) => (
        <div
          key={file.id}
          className={`${card} flex flex-wrap items-center gap-4`}
        >
          <div className="h-16 w-24 overflow-hidden rounded-lg bg-[#211b35]">
            {file.mime.startsWith("image/") && (
              <img
                src={`${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/files/${file.id}/image`}
                alt=""
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{file.name}</p>
            <p className="text-sm text-zinc-400">
              {sizeOf(Number(file.size), languageOf(i18n.language))} ·{" "}
              {formatDate(new Date(file.createdAt), languageOf(i18n.language))}
            </p>
          </div>
          <select
            className={`${field} max-w-52`}
            aria-label={t("import.destination")}
            value={destinations[file.id] ?? ""}
            onChange={(event) =>
              setDestinations((old) => ({
                ...old,
                [file.id]: event.target.value,
              }))
            }
          >
            <option value="">{t("import.chooseFolder")}</option>
            {folders.data
              ?.filter((folder) => folder.name !== "Inbox")
              .map((folder) => (
                <option value={folder.id} key={folder.id}>
                  {folder.name}
                </option>
              ))}
          </select>
          <button
            className={secondary}
            disabled={!destinations[file.id] || move.isPending}
            onClick={() =>
              move.mutate({
                id: file.id,
                folderId: destinations[file.id] ?? null,
              })
            }
          >
            {t("import.move")}
          </button>
          <Link
            className={secondary}
            to={`/admin/media/new?fileId=${encodeURIComponent(file.id)}`}
          >
            {t("import.createMovie")}
          </Link>
          <button
            className="rounded-full border border-red-400/30 px-5 py-2.5 text-red-200 hover:bg-red-400/10"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(t("import.deleteConfirm")))
                remove.mutate(file.id);
            }}
          >
            {t("import.delete")}
          </button>
        </div>
      ))}
      {inbox.data && inbox.data.pages > 1 && (
        <div className="flex items-center gap-3">
          <button
            className={secondary}
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t("import.previous")}
          </button>
          <span>
            {formatNumber(page, languageOf(i18n.language))} /{" "}
            {formatNumber(inbox.data.pages, languageOf(i18n.language))}
          </span>
          <button
            className={secondary}
            disabled={page >= inbox.data.pages}
            onClick={() => setPage(page + 1)}
          >
            {t("import.next")}
          </button>
        </div>
      )}
    </section>
  );
}

export function ImportPage() {
  const { t } = useTranslation("admin");
  const [tab, setTab] = useState<Tab>("connect");
  return (
    <main className="mx-auto max-w-7xl px-6 py-12 sm:px-8 lg:px-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.24em] text-[#a99aff]">
            {t("eyebrow")}
          </p>
          <h1 className="mt-2 text-4xl font-semibold">{t("import.title")}</h1>
          <p className="mt-2 text-zinc-400">{t("import.description")}</p>
        </div>
        <Link to="/admin" className={secondary}>
          {t("import.back")}
        </Link>
      </div>
      <nav
        className="mb-8 flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-white/5 p-2"
        aria-label={t("import.tabs")}
      >
        {(["connect", "scan", "inbox"] as const).map((value) => (
          <button
            key={value}
            className={tab === value ? button : secondary}
            aria-current={tab === value ? "page" : undefined}
            onClick={() => setTab(value)}
          >
            {t(
              value === "connect"
                ? "import.tabConnect"
                : value === "scan"
                  ? "import.tabScan"
                  : "import.tabInbox",
            )}
          </button>
        ))}
      </nav>
      {tab === "connect" ? (
        <ConnectTab />
      ) : tab === "scan" ? (
        <ScanTab />
      ) : (
        <InboxTab />
      )}
    </main>
  );
}
