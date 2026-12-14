import Link from "next/link";
import { ArrowRight, Coins, Building2, FileSpreadsheet, Bot } from "lucide-react";
import { readCommittedJson, type DecisionLogEntry } from "@/lib/data-loader";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default function SolutionsPage() {
  const logs = readCommittedJson<DecisionLogEntry[]>("data/decision-log.json");
  const committedRun = [...logs]
    .reverse()
    .find((entry) => entry.evidenceId && entry.harvestSignature);

  const segments = [
    {
      id: "holders",
      icon: Coins,
      tag: "INDIVIDUAL STAKERS",
      title: "Solana LST Holders",
      problem:
        "Selling staked SOL to harvest a 2026 drawdown triggers unstaking delays or loses staking yield.",
      solution:
        "EVENLOT rotates directly into a twin LST (JitoSOL ↔ mSOL ↔ bSOL) only when CoinGecko paired liquidity and Jupiter v2 slippage prove positive net tax benefit.",
    },
    {
      id: "treasuries",
      icon: Building2,
      tag: "DAO & PROTOCOL TREASURIES",
      title: "Multi-Lot Treasury Managers",
      problem:
        "Granting an external bot full wallet signer authority violates treasury risk policies.",
      solution:
        "EVENLOT uses scoped SPL ApproveChecked allowances capped to exact harvestRawAmount, enforced on-chain by the SPL Token program.",
    },
    {
      id: "analysts",
      icon: FileSpreadsheet,
      tag: "TAX & ACCOUNTING TEAMS",
      title: "DeFi Tax Analysts & CPAs",
      problem:
        "Reconstructing lot-level cost basis and swap proceeds from raw signatures takes hours before Dec 31.",
      solution:
        "One-click RFC-4180 Form 8949-ready CSV export citing CoinGecko daily USD dates, proceeds, cost basis, and replacement twin.",
    },
    {
      id: "agents",
      icon: Bot,
      tag: "AI AGENT BUILDERS",
      title: "Autonomous Agent Workflows",
      problem:
        "LLMs hallucinate tax math and DEX slippage when prompted directly on financial positions.",
      solution:
        "Call /api/mcp over JSON-RPC 2.0 (evaluate_lst_harvest, get_harvest_log) to retrieve deterministic verdicts grounded in live CoinGecko + Jupiter quotes.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#fefefc] text-[#0c1424]">
      <SiteHeader darkHero />

      <section className="bg-[#090b11] py-16 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-[#c7175f]" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
              Solutions
            </span>
          </div>
          <h1 className="mt-3 max-w-3xl text-[36px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[48px]">
            Built for stakers, treasuries, analysts, and autonomous agents.
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-[#8c9bb5]">
            Every user gets deterministic lot evaluation, strict twin-swap
            discipline, and verifiable Devnet execution receipts.
          </p>
        </div>
      </section>

      <main className="arch-grid mx-auto max-w-[1200px] space-y-8 px-5 py-16 sm:px-8">
        <div className="grid gap-6 md:grid-cols-2">
          {segments.map((seg) => {
            const Icon = seg.icon;
            return (
              <section
                key={seg.id}
                id={seg.id}
                className="card-lift flex flex-col justify-between rounded-[5px] border border-[#e3e8ef] bg-white p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f]">
                      {seg.tag}
                    </span>
                    <Icon className="h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
                  </div>
                  <h2 className="mt-3 text-[22px] font-medium tracking-[-0.015em] text-[#0c1424]">
                    {seg.title}
                  </h2>
                  <p className="mt-3 text-[14px] leading-relaxed text-[#4f5d75]">
                    <strong className="text-[#0c1424]">Challenge:</strong>{" "}
                    {seg.problem}
                  </p>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-[#4f5d75]">
                    <strong className="text-[#0c1424]">EVENLOT:</strong>{" "}
                    {seg.solution}
                  </p>
                </div>

                <div className="mt-6 border-t border-[#e3e8ef] pt-4">
                  <Link
                    href="/app"
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#c7175f] hover:underline"
                  >
                    Try in Harvester Console
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      </main>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
