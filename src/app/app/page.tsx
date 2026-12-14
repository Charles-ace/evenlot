import fs from "fs";
import path from "path";
import {
  CommittedEvidence,
  DecisionLogItem,
  HarvesterConsole,
  SecurityProof,
} from "@/components/HarvesterConsole";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { getActiveSnapshot } from "@/lib/coingecko";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ConsolePage() {
  const { snapshot, liveUnavailable, banner } = await getActiveSnapshot({
    refresh: false,
  });

  const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
  const cooldowns = fs.existsSync(cdPath)
    ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
    : [];

  const summary = evaluateHarvestPlan({
    lots: buildDefaultPresetLots(snapshot),
    activeCooldowns: cooldowns,
    snapshot,
  });

  const proofPath = path.resolve(process.cwd(), "data/security-proof.json");
  const securityProof = fs.existsSync(proofPath)
    ? (JSON.parse(fs.readFileSync(proofPath, "utf8")) as SecurityProof)
    : null;

  const logPath = path.resolve(process.cwd(), "data/decision-log.json");
  const decisionLog = fs.existsSync(logPath)
    ? (JSON.parse(fs.readFileSync(logPath, "utf8")) as DecisionLogItem[])
    : [];

  const latestEvId = decisionLog
    .slice()
    .reverse()
    .find((e) => e.evidenceId)?.evidenceId;
  let committedEvidence: CommittedEvidence | null = null;
  if (latestEvId && /^[a-f0-9]{64}$/.test(latestEvId)) {
    const evPath = path.resolve(process.cwd(), `data/evidence/${latestEvId}.json`);
    if (fs.existsSync(evPath)) {
      committedEvidence = JSON.parse(
        fs.readFileSync(evPath, "utf8")
      ) as CommittedEvidence;
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader active="console" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <HarvesterConsole
          initialServerDate={snapshot.meta.serverDate}
          initialLiveUnavailable={liveUnavailable}
          initialBanner={banner}
          initialSummary={summary}
          initialSecurityProof={securityProof}
          initialDecisionLog={decisionLog}
          initialCommittedEvidence={committedEvidence}
        />
      </main>
      <SiteFooter pinnedHash={latestEvId || null} />
    </div>
  );
}
