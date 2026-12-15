import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/coingecko";
import { buildForm8949Csv } from "@/lib/csv";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry } from "@/lib/types";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawParams = {
    marginalTaxRatePct: sp.get("marginalTaxRatePct"),
    minBenefitToCostRatio: sp.get("minBenefitToCostRatio"),
    washCooldownDays: sp.get("washCooldownDays"),
    minPoolDepthMultiple: sp.get("minPoolDepthMultiple"),
  };

  for (const [name, raw] of Object.entries(rawParams)) {
    if (raw !== null && raw.trim() !== "" && !Number.isFinite(Number(raw))) {
      return NextResponse.json(
        { error: `Query parameter ${name} must be a finite number.` },
        { status: 400 }
      );
    }
  }

  const { snapshot } = await getActiveSnapshot({ refresh: false });
  const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
  const cooldowns = fs.existsSync(cdPath)
    ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
    : [];

  try {
    const summary = evaluateHarvestPlan({
      lots: buildDefaultPresetLots(snapshot),
      marginalTaxRatePct: rawParams.marginalTaxRatePct
        ? Number(rawParams.marginalTaxRatePct)
        : undefined,
      minBenefitToCostRatio: rawParams.minBenefitToCostRatio
        ? Number(rawParams.minBenefitToCostRatio)
        : undefined,
      washCooldownDays: rawParams.washCooldownDays
        ? Number(rawParams.washCooldownDays)
        : undefined,
      minPoolDepthMultiple: rawParams.minPoolDepthMultiple
        ? Number(rawParams.minPoolDepthMultiple)
        : undefined,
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
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid CSV query parameters." },
      { status: 400 }
    );
  }
}
