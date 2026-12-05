import type { ReactNode } from "react";

interface AuthCardProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthCard({
  eyebrow,
  title,
  description,
  children,
  footer,
}: AuthCardProps) {
  return (
    <main className="relative isolate flex min-h-[calc(100vh-130px)] items-center justify-center overflow-hidden px-5 py-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 -z-10 size-[480px] -translate-x-1/2 rounded-full bg-[#6d4aff]/20 blur-[120px]"
      />
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171720]/80 p-7 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-10">
        <p className="text-xs font-bold tracking-[0.22em] text-[#aa9aff] uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 text-sm text-zinc-400">{description}</p>
        <div className="mt-8">{children}</div>
        <div className="mt-8 border-t border-white/10 pt-6 text-center text-sm text-zinc-400">
          {footer}
        </div>
      </div>
    </main>
  );
}
