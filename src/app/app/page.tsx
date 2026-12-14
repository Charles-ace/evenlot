import { getActiveSnapshot } from "@/lib/coingecko";
import { buildDefaultPresetLots } from "@/lib/presets";
import { evaluateHarvestPlan } from "@/lib/engine";
import {
  readCommittedJson,
  type DecisionLogEntry,
  type SecurityProof,
} from "@/lib/data-loader";
import type { CooldownEntry } from "@/lib/types";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { HarvesterConsole } from "@/components/HarvesterConsole";

export const dynamic = "force-dynamic";

export default async function AppConsolePage() {
  const activeSnapshot = await getActiveSnapshot();
  const cooldowns = readCommittedJson<CooldownEntry[]>("data/cooldowns.json");
  const logs = readCommittedJson<DecisionLogEntry[]>("data/decision-log.json");
  const securityProof = readCommittedJson<SecurityProof>(
    "data/security-proof.json"
  );
  const defaultLots = buildDefaultPresetLots(activeSnapshot.snapshot);
  const initialEvaluation = evaluateHarvestPlan({
    lots: defaultLots,
    marginalTaxRatePct: 25,
    minBenefitToCostRatio: 1.5,
    washCooldownDays: 30,
    minPoolDepthMultiple: 5,
    activeCooldowns: cooldowns,
    snapshot: activeSnapshot.snapshot,
  });

  const committedRun = [...logs]
    .reverse()
    .find((entry) => entry.evidenceId && entry.harvestSignature);

  return (
    <div className="min-h-screen bg-[#fefefc] text-[#0c1424]">
      <SiteHeader darkHero />

      <section className="bg-[#090b11] py-12 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-[#c7175f]" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
              Autonomous Harvester Console
            </span>
          </div>
          <h1 className="mt-3 text-[32px] leading-[1.12] font-medium tracking-[-0.025em] text-white sm:text-[42px]">
            Triage 2026 LST lots and execute Devnet harvests.
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[#8c9bb5]">
            Adjust policy sliders, inspect CoinGecko paired pool depth and
            Jupiter Swap v2 round-trip bps, trigger a scoped SPL ApproveChecked
            rehearsal, and verify the SHA-256 SPL Memo in your browser.
          </p>
        </div>
      </section>

      <main className="arch-grid mx-auto max-w-[1200px] px-5 py-10 sm:px-8">
        <HarvesterConsole
          initialSnapshot={activeSnapshot}
          initialEvaluation={initialEvaluation}
          initialLogs={logs}
          securityProof={securityProof}
          defaultLots={defaultLots}
        />
      </main>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
