import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/coingecko";
import { buildForm8949Csv } from "@/lib/csv";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry } from "@/lib/types";

export async function GET(req: NextRequest) {
  const { snapshot } = await getActiveSnapshot({ refresh: false });
  const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
  const cooldowns = fs.existsSync(cdPath)
    ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
    : [];

  const sp = req.nextUrl.searchParams;
  const tax = sp.get("marginalTaxRatePct");
  const ratio = sp.get("minBenefitToCostRatio");
  const cd = sp.get("washCooldownDays");

  const summary = evaluateHarvestPlan({
    lots: buildDefaultPresetLots(snapshot),
    marginalTaxRatePct: tax ? Number(tax) : undefined,
    minBenefitToCostRatio: ratio ? Number(ratio) : undefined,
    washCooldownDays: cd ? Number(cd) : undefined,
    activeCooldowns: cooldowns,
    snapshot,
  });

  const csv = buildForm8949Csv(summary);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="evenlot-form8949-rehearsal.csv"',
    },
  });
}
