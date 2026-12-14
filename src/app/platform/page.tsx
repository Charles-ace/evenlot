import Link from "next/link";
import { ArrowRight, Database, ShieldCheck, SlidersHorizontal, Cpu } from "lucide-react";
import { getActiveSnapshot } from "@/lib/coingecko";
import { SUPPORTED_LSTS } from "@/lib/config";
import { readCommittedJson, type DecisionLogEntry } from "@/lib/data-loader";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

function fmtUsd(value: number) {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default async function PlatformPage() {
  const { snapshot } = await getActiveSnapshot();
  const logs = readCommittedJson<DecisionLogEntry[]>("data/decision-log.json");
  const committedRun = [...logs]
    .reverse()
    .find((entry) => entry.evidenceId && entry.harvestSignature);

  const sampleQuotes = snapshot.jupiterQuotes.filter(
    (q) => q.fromAsset === "JitoSOL" && q.toAsset === "mSOL" && q.routeValid
  );

  return (
    <div className="min-h-screen bg-[#fefefc] text-[#0c1424]">
      <SiteHeader darkHero />

      <section className="bg-[#090b11] py-16 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-[#c7175f]" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
              Platform Architecture
            </span>
          </div>
          <h1 className="mt-3 max-w-3xl text-[36px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[48px]">
            Four deterministic stages from CoinGecko data to Solana settlement.
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-[#8c9bb5]">
            EVENLOT separates market intelligence, policy evaluation, and
            non-custodial execution so every tax-loss harvest is auditable
            before any transaction is signed.
          </p>
        </div>
      </section>

      <main className="arch-grid mx-auto max-w-[1200px] space-y-16 px-5 py-16 sm:px-8">
        <section className="rounded-[6px] border border-[#e3e8ef] bg-[#f1f3f7] p-7 sm:p-9">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Database,
                step: "01 · INGEST",
                title: "CoinGecko Pro Snapshot",
                desc: "Pulls spot USD prices, 365-day daily historical bars, and two-sided DEX pool reserves anchored to HTTP Date.",
              },
              {
                icon: ShieldCheck,
                step: "02 · VERIFY",
                title: "Liquidity & Cooldown Gate",
                desc: "Rejects twins in a 30-day wash window or with paired DEX reserves below 5× lot notional.",
              },
              {
                icon: SlidersHorizontal,
                step: "03 · DETERMINE",
                title: "Jupiter v2 Cost Gate",
                desc: "Quotes discrete round-trip slippage ($500–$20k) + 10,000 lamports fee against marginal tax savings.",
              },
              {
                icon: Cpu,
                step: "04 · SETTLE",
                title: "SPL ApproveChecked + Memo",
                desc: "Delegates exact harvestRawAmount on Devnet and writes canonical JSON SHA-256 to SPL Memo.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-[5px] border border-[#e3e8ef] bg-white p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#c7175f]">
                      {item.step}
                    </span>
                    <Icon className="h-4 w-4 text-[#c7175f]" strokeWidth={1.6} />
                  </div>
                  <h2 className="mt-4 text-[17px] font-semibold text-[#0c1424]">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#4f5d75]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section id="pools" className="space-y-4">
          <div>
            <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
              CoinGecko Onchain Paired Reserves
            </span>
            <h2 className="mt-1 text-[26px] font-medium tracking-[-0.02em] text-[#0c1424]">
              Live LST Pool Depth ({snapshot.meta.serverUtcIso.slice(0, 10)})
            </h2>
          </div>

          <div className="overflow-x-auto rounded-[5px] border border-[#e3e8ef] bg-white">
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e3e8ef] bg-[#f6f7fa] font-mono text-[10px] tracking-[0.06em] text-[#6b7a92] uppercase">
                  <th className="px-5 py-3">Asset</th>
                  <th className="px-4 py-3">Spot USD</th>
                  <th className="px-4 py-3">2026 Drawdown</th>
                  <th className="px-4 py-3">Top DEX</th>
                  <th className="px-4 py-3">Paired Liquidity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3e8ef]">
                {SUPPORTED_LSTS.map((sym) => {
                  const asset = snapshot.assets[sym];
                  const hist = snapshot.history[sym];
                  const pool = snapshot.pools[sym];
                  return (
                    <tr key={sym}>
                      <td className="px-5 py-4 font-semibold text-[#0c1424]">
                        {sym}
                      </td>
                      <td className="px-4 py-4 tabular-nums">
                        {fmtUsd(asset.priceUsd)}
                      </td>
                      <td className="px-4 py-4 tabular-nums text-[#c7175f]">
                        {hist.drawdownFromHighPct != null
                          ? `${hist.drawdownFromHighPct.toFixed(2)}%`
                          : "—"}
                      </td>
                      <td className="px-4 py-4 font-mono text-[12px] text-[#4f5d75]">
                        {pool?.dex ?? "—"}
                      </td>
                      <td className="px-4 py-4 tabular-nums font-medium text-[#0c1424]">
                        {pool && !pool.omitted
                          ? fmtUsd(pool.pairedLiquidityUsd)
                          : "Omitted"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
              Jupiter Swap v2 Telemetry
            </span>
            <h2 className="mt-1 text-[26px] font-medium tracking-[-0.02em] text-[#0c1424]">
              JitoSOL → mSOL → JitoSOL Round-Trip Slippage
            </h2>
          </div>

          <div className="overflow-x-auto rounded-[5px] border border-[#e3e8ef] bg-white">
            <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e3e8ef] bg-[#f6f7fa] font-mono text-[10px] tracking-[0.06em] text-[#6b7a92] uppercase">
                  <th className="px-5 py-3">USD Bucket</th>
                  <th className="px-4 py-3">Round-Trip (bps)</th>
                  <th className="px-4 py-3">Implied One-Way (bps)</th>
                  <th className="px-4 py-3">Router</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3e8ef]">
                {sampleQuotes.map((q) => (
                  <tr key={q.usdBucket}>
                    <td className="px-5 py-3.5 tabular-nums font-semibold">
                      ${q.usdBucket.toLocaleString("en-US")}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-[#c7175f]">
                      {q.roundTripBps != null
                        ? `${q.roundTripBps.toFixed(2)} bps`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-[#4f5d75]">
                      {q.oneWayImpliedBps != null
                        ? `${q.oneWayImpliedBps.toFixed(2)} bps`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#4f5d75]">
                      {q.leg1Router ?? "Jupiter v2"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          id="mcp"
          className="flex flex-wrap items-center justify-between gap-4 rounded-[5px] border border-[#e3e8ef] bg-white p-7"
        >
          <div className="space-y-1">
            <h3 className="text-[19px] font-semibold text-[#0c1424]">
              Ready to test the deterministic evaluator or /api/mcp?
            </h3>
            <p className="text-[14px] text-[#4f5d75]">
              Launch the interactive Harvester Console with live 2026 lots.
            </p>
          </div>
          <Link
            href="/app"
            className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#ad1252]"
          >
            Open Console
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </main>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
