import Link from "next/link";
import { ArrowRight, FileSpreadsheet, ShieldAlert, Clock } from "lucide-react";
import { readCommittedJson, type DecisionLogEntry } from "@/lib/data-loader";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default function CompliancePage() {
  const logs = readCommittedJson<DecisionLogEntry[]>("data/decision-log.json");
  const committedRun = [...logs]
    .reverse()
    .find((entry) => entry.evidenceId && entry.harvestSignature);

  return (
    <div className="min-h-screen bg-[#fefefc] text-[#0c1424]">
      <SiteHeader darkHero />

      <section className="bg-[#090b11] py-16 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-[#c7175f]" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
              Tax Methodology &amp; Guardrails
            </span>
          </div>
          <h1 className="mt-3 max-w-3xl text-[36px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[48px]">
            Deterministic rules for basis, wash windows, and Form 8949 exports.
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-[#8c9bb5]">
            Informational only — not tax advice. EVENLOT encodes explicit,
            configurable tax-loss harvesting heuristics and cites every source
            price.
          </p>
        </div>
      </section>

      <main className="arch-grid mx-auto max-w-[1200px] space-y-12 px-5 py-16 sm:px-8">
        <div className="grid divide-y divide-[#e3e8ef] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-7">
            <Clock className="mb-4 h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
            <h2 className="text-[18px] font-semibold text-[#0c1424]">
              365-Day CoinGecko Basis
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#4f5d75]">
              Cost basis is resolved strictly from CoinGecko daily USD history
              within 365 days of server UTC. Older lots return{" "}
              <code className="font-mono text-[12px]">UNSUPPORTED_PRE_365D</code>{" "}
              rather than guessing.
            </p>
          </div>

          <div id="wash" className="p-7">
            <ShieldAlert
              className="mb-4 h-5 w-5 text-[#c7175f]"
              strokeWidth={1.6}
            />
            <h2 className="text-[18px] font-semibold text-[#0c1424]">
              30-Day Twin Discipline
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#4f5d75]">
              Any asset rotated within the configured{" "}
              <code className="font-mono text-[12px]">washCooldownDays</code>{" "}
              window is blocked via{" "}
              <code className="font-mono text-[12px]">SKIP_COOLDOWN</code> or
              excluded in{" "}
              <code className="font-mono text-[12px]">skippedTwins</code>.
            </p>
          </div>

          <div id="form8949" className="p-7">
            <FileSpreadsheet
              className="mb-4 h-5 w-5 text-[#c7175f]"
              strokeWidth={1.6}
            />
            <h2 className="text-[18px] font-semibold text-[#0c1424]">
              Form 8949-Ready CSV
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#4f5d75]">
              Exports RFC-4180 CSV rows with property description, date
              acquired, rehearsal sale date, proceeds, cost basis, gain/loss,
              and CoinGecko source attribution.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/api/csv"
            className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#ad1252]"
          >
            Download Form 8949 CSV
            <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/app"
            className="btn-tactile inline-flex items-center gap-2 rounded-[4px] border border-[#e3e8ef] bg-[#f6f4ee] px-5 py-2.5 text-[14px] font-medium text-[#0c1424]"
          >
            Adjust Policy in Console
          </Link>
        </div>
      </main>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
