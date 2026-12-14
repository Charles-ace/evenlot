"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "./BrandMark";
import { APP_NAME } from "@/lib/config";

interface SiteHeaderProps {
  darkHero?: boolean;
}

const NAV_LINKS = [
  { href: "/platform", label: "Platform" },
  { href: "/solutions", label: "Solutions" },
  { href: "/compliance", label: "Compliance" },
  { href: "/proofs", label: "Proofs" },
  { href: "/app", label: "Console" },
];

export function SiteHeader({ darkHero = false }: SiteHeaderProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const useDarkChrome = darkHero && !scrolled;

  return (
    <header
      className={`sticky top-0 z-50 transition-colors duration-200 ${
        useDarkChrome ? "nav-glass-dark text-white" : "nav-glass-light text-[#0c1424]"
      }`}
    >
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <Link href="/" className="shrink-0 focus:outline-none">
          <BrandMark tone={useDarkChrome ? "dark" : "light"} />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative py-1 text-[14px] font-medium transition-colors ${
                  active
                    ? useDarkChrome
                      ? "text-white"
                      : "text-[#0c1424]"
                    : useDarkChrome
                    ? "text-[#8c9bb5] hover:text-white"
                    : "text-[#4f5d75] hover:text-[#0c1424]"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-0.5 left-0 h-[2px] rounded-full bg-[#c7175f]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <span
            className={`hidden lg:inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.04em] ${
              useDarkChrome
                ? "border-white/15 bg-white/5 text-[#33e9da]"
                : "border-[#e3e8ef] bg-[#f6f7fa] text-[#4f5d75]"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#33e9da]" />
            Devnet rehearsal · Test tokens (MOCKED)
          </span>

          <Link
            href="/app"
            className="btn-tactile inline-flex items-center gap-1.5 rounded-[4px] bg-[#c7175f] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#ad1252]"
          >
            Launch Console
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((v) => !v)}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-[4px] border md:hidden ${
              useDarkChrome
                ? "border-white/15 text-white"
                : "border-[#e3e8ef] text-[#0c1424]"
            }`}
          >
            {mobileOpen ? (
              <X className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className={`border-t px-5 py-4 md:hidden ${
            useDarkChrome
              ? "border-white/10 bg-[#090b11] text-white"
              : "border-[#e3e8ef] bg-white text-[#0c1424]"
          }`}
        >
          <div className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between rounded-[4px] px-3 py-2 text-[14px] font-medium ${
                    active
                      ? "bg-[#c7175f]/10 text-[#c7175f]"
                      : useDarkChrome
                      ? "text-[#8c9bb5]"
                      : "text-[#4f5d75]"
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#c7175f]" />
                  )}
                </Link>
              );
            })}
            <div className="mt-2 pt-2 border-t border-current/10 font-mono text-[10px] text-[#8c9bb5]">
              Devnet rehearsal · Test tokens (MOCKED)
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

interface SiteFooterProps {
  pinnedHash?: string;
}

export function SiteFooter({ pinnedHash }: SiteFooterProps) {
  return (
    <footer className="bg-[#07090f] text-white">
      <div className="mx-auto max-w-[1200px] px-5 pt-16 pb-10 sm:px-8">
        <div className="flex flex-col justify-between gap-6 pb-10 md:flex-row md:items-end">
          <div className="max-w-md space-y-3">
            <BrandMark tone="dark" />
            <p className="text-[14px] leading-relaxed text-[#8c9bb5]">
              Autonomous tax-loss harvesting and Form 8949-ready accounting
              infrastructure for Solana liquid staking tokens.
            </p>
          </div>
          {pinnedHash && (
            <div className="rounded-[4px] border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-[#8c9bb5]">
              Committed Devnet Memo:{" "}
              <span className="text-white">{pinnedHash.slice(0, 14)}…</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-8 border-t border-white/12 py-12 sm:grid-cols-3 md:grid-cols-5">
          <div className="space-y-3">
            <p className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#8c9bb5] uppercase">
              Platform
            </p>
            <ul className="space-y-2 text-[13px] text-[#cfd6e3]">
              <li>
                <Link href="/platform" className="hover:text-white">
                  Architecture Overview
                </Link>
              </li>
              <li>
                <Link href="/app" className="hover:text-white">
                  Harvester Console
                </Link>
              </li>
              <li>
                <Link href="/platform#pools" className="hover:text-white">
                  Paired Pool Depth
                </Link>
              </li>
              <li>
                <Link href="/platform#mcp" className="hover:text-white">
                  MCP Agent Interface
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#8c9bb5] uppercase">
              Solutions
            </p>
            <ul className="space-y-2 text-[13px] text-[#cfd6e3]">
              <li>
                <Link href="/solutions#holders" className="hover:text-white">
                  LST Holders
                </Link>
              </li>
              <li>
                <Link href="/solutions#treasuries" className="hover:text-white">
                  DAO Treasuries
                </Link>
              </li>
              <li>
                <Link href="/solutions#analysts" className="hover:text-white">
                  DeFi Tax Analysts
                </Link>
              </li>
              <li>
                <Link href="/solutions#agents" className="hover:text-white">
                  Autonomous Agents
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#8c9bb5] uppercase">
              Compliance
            </p>
            <ul className="space-y-2 text-[13px] text-[#cfd6e3]">
              <li>
                <Link href="/compliance" className="hover:text-white">
                  Tax Methodology
                </Link>
              </li>
              <li>
                <Link href="/compliance#wash" className="hover:text-white">
                  30-Day Twin Discipline
                </Link>
              </li>
              <li>
                <Link href="/compliance#form8949" className="hover:text-white">
                  Form 8949 CSV Schema
                </Link>
              </li>
              <li>
                <a href="/api/csv" className="hover:text-white">
                  Download Sample CSV
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#8c9bb5] uppercase">
              Proofs
            </p>
            <ul className="space-y-2 text-[13px] text-[#cfd6e3]">
              <li>
                <Link href="/proofs" className="hover:text-white">
                  Over-Cap Revert (0x1)
                </Link>
              </li>
              <li>
                <Link href="/proofs#rehearsal" className="hover:text-white">
                  Devnet SPL Memo Audit
                </Link>
              </li>
              <li>
                <Link href="/proofs#honesty" className="hover:text-white">
                  Real vs. Mocked Scope
                </Link>
              </li>
              <li>
                <Link href="/app#decision-log" className="hover:text-white">
                  Decision Log
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#8c9bb5] uppercase">
              Data &amp; Specs
            </p>
            <ul className="space-y-2 text-[13px] text-[#cfd6e3]">
              <li>
                <a
                  href="https://www.coingecko.com/en/api"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#33e9da] hover:underline"
                >
                  Data by Coingecko API
                </a>
              </li>
              <li>
                <a href="/api/snapshot" className="hover:text-white">
                  Live Snapshot JSON
                </a>
              </li>
              <li>
                <a href="/api/log" className="hover:text-white">
                  Decision Log JSON
                </a>
              </li>
              <li>
                <a href="/api/mcp" className="hover:text-white">
                  MCP Tools Endpoint
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-white/12 pt-8 text-[12px] text-[#8c9bb5] sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <span>© 2026 {APP_NAME}</span>
            <span>·</span>
            <span>Informational only — not tax advice.</span>
            <span>·</span>
            <span>Devnet rehearsal uses test SPL mints.</span>
          </div>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-white hover:text-[#33e9da]"
          >
            Data by Coingecko API ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
