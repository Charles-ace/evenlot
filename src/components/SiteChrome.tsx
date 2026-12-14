import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { COINGECKO_ATTRIBUTION } from "@/lib/config";

export function SiteHeader({ active }: { active: "landing" | "console" }) {
  return (
    <>
      <div className="top-blur" aria-hidden="true">
        <div />
        <div />
        <div />
        <div />
        <div />
        <div />
      </div>
      <header className="sticky top-0 z-50 border-b border-[#d6d6dc]/70 bg-[#f1f1f3]/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="shrink-0">
              <BrandMark />
            </Link>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#1f4fe0]/25 bg-[#eaf0fd] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#1f4fe0]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1f4fe0]" />
              Devnet rehearsal · Test tokens (MOCKED)
            </span>
          </div>

          <nav className="flex items-center gap-2 text-xs sm:text-sm">
            <Link
              href="/"
              className={`rounded-full px-3 py-1.5 font-medium transition ${
                active === "landing"
                  ? "bg-[#1c1c1f] text-white"
                  : "text-[#5a5a64] hover:text-[#1c1c1f]"
              }`}
            >
              Overview
            </Link>
            <Link
              href="/app"
              className={`rounded-full px-3.5 py-1.5 font-medium transition ${
                active === "console"
                  ? "bg-[#1f4fe0] text-white shadow-sm"
                  : "border border-[#d6d6dc] bg-white/80 text-[#1c1c1f] hover:border-[#1c1c1f]/40"
              }`}
            >
              Agent Console
            </Link>
            <a
              href="#repo"
              aria-label="GitHub Repository"
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#d6d6dc] bg-white/80 px-3 py-1.5 font-mono text-[11px] font-medium text-[#5a5a64] hover:text-[#1c1c1f]"
            >
              REPO
              <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
            </a>
          </nav>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ pinnedHash }: { pinnedHash?: string | null }) {
  return (
    <footer className="border-t border-[#d6d6dc] bg-white/75 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-[#5a5a64] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-medium text-[#1c1c1f]">
            Informational only — not tax advice. Devnet rehearsal uses test SPL mints.
          </p>
          {pinnedHash && (
            <p className="font-mono text-[11px] text-[#7c7c88]">
              PINNED RECEIPT SHA-256: <span className="text-[#1c1c1f]">{pinnedHash.slice(0, 16)}…{pinnedHash.slice(-8)}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#1f4fe0] hover:underline"
          >
            {COINGECKO_ATTRIBUTION}
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
          </a>
          <span className="text-[#d6d6dc]">|</span>
          <span className="font-mono text-[11px] uppercase tracking-wider">
            SOL · JitoSOL · mSOL · bSOL
          </span>
        </div>
      </div>
    </footer>
  );
}
