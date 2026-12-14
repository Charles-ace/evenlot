import Link from "next/link";
import { ShieldCheck, ArrowUpRight } from "lucide-react";
import { APP_NAME, COINGECKO_ATTRIBUTION } from "@/lib/config";

export function SiteHeader({ active }: { active: "landing" | "console" }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F8FAFC]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-900"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <span>{APP_NAME}</span>
          </Link>
          <span className="hidden sm:inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
            Devnet rehearsal · Test tokens (MOCKED)
          </span>
        </div>

        <nav className="flex items-center gap-2 sm:gap-4 text-sm">
          <Link
            href="/"
            className={`rounded-full px-3 py-1 transition-colors ${
              active === "landing"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Overview
          </Link>
          <Link
            href="/app"
            className={`rounded-full px-3 py-1 transition-colors ${
              active === "console"
                ? "bg-[#1D4ED8] text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Agent Console
          </Link>
          <a
            href="#repo"
            aria-label="GitHub Repository"
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-slate-300"
          >
            GitHub
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Informational only — not tax advice. Devnet rehearsal uses test SPL mints.
        </p>
        <div className="flex items-center gap-4">
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline"
          >
            {COINGECKO_ATTRIBUTION}
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
          </a>
          <span className="text-slate-300">|</span>
          <span>LST-Only: SOL · JitoSOL · mSOL · bSOL</span>
        </div>
      </div>
    </footer>
  );
}
