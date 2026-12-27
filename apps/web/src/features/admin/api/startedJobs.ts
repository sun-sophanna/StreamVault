export type StartedJobKind = "import" | "upload" | "admin";
export interface StartedJob { kind: StartedJobKind; id: string }
const storageKey = "sv-started-jobs";
export const startedJobEvent = "sv-started-jobs-changed";

export function readStartedJobs(): StartedJob[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(value) ? (value as unknown[]).filter((item): item is StartedJob => {
      if (typeof item !== "object" || item === null) return false;
      const candidate = item as Record<string, unknown>;
      return (candidate.kind === "import" || candidate.kind === "upload" || candidate.kind === "admin") && typeof candidate.id === "string";
    }) : [];
  } catch { return []; }
}

function write(items: StartedJob[]): void {
  sessionStorage.setItem(storageKey, JSON.stringify(items.slice(-20)));
  window.dispatchEvent(new Event(startedJobEvent));
}

export function rememberStartedJob(kind: StartedJobKind, id: string): void {
  const items = readStartedJobs().filter((item) => item.kind !== kind || item.id !== id);
  write([...items, { kind, id }]);
}

export function forgetStartedJob(kind: StartedJobKind, id: string): void {
  write(readStartedJobs().filter((item) => item.kind !== kind || item.id !== id));
}
