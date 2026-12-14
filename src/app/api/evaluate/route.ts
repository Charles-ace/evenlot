import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/coingecko";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry, LotInput } from "@/lib/types";

function readCooldowns(): CooldownEntry[] {
  const p = path.resolve(process.cwd(), "data/cooldowns.json");
  if (!fs.existsSync(p)) return [];
  return JSON.parse(fs.readFileSync(p, "utf8")) as CooldownEntry[];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      lots?: LotInput[];
      marginalTaxRatePct?: number;
      minBenefitToCostRatio?: number;
      washCooldownDays?: number;
      minPoolDepthMultiple?: number;
    };

    const { snapshot, mode, liveUnavailable, banner } = await getActiveSnapshot({
      refresh: false,
    });
    const lots =
      Array.isArray(body.lots) && body.lots.length > 0
        ? body.lots
        : buildDefaultPresetLots(snapshot);

    const summary = evaluateHarvestPlan({
      lots,
      marginalTaxRatePct: body.marginalTaxRatePct,
      minBenefitToCostRatio: body.minBenefitToCostRatio,
      washCooldownDays: body.washCooldownDays,
      minPoolDepthMultiple: body.minPoolDepthMultiple,
      activeCooldowns: readCooldowns(),
      snapshot,
    });

    return NextResponse.json({
      mode,
      liveUnavailable,
      banner,
      summary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid evaluation request" },
      { status: 400 }
    );
  }
}
