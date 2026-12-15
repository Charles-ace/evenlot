import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/coingecko";
import { executeDelegatedHarvestRehearsal } from "@/lib/devnet";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry, LotInput } from "@/lib/types";

const ipHits = new Map<string, number[]>();
let dailyCount = 0;
let dailyWindowDate = new Date().toISOString().slice(0, 10);

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 5) {
    return NextResponse.json(
      { error: "Rate limit exceeded (max 5 requests/minute per IP)." },
      { status: 429 }
    );
  }
  recent.push(now);
  ipHits.set(ip, recent);

  const today = new Date().toISOString().slice(0, 10);
  if (today !== dailyWindowDate) {
    dailyWindowDate = today;
    dailyCount = 0;
  }
  if (dailyCount >= 50) {
    return NextResponse.json(
      { error: "Daily rehearsal cap reached (50/day per instance)." },
      { status: 429 }
    );
  }

  try {
    let body: {
      lotId?: unknown;
      lots?: LotInput[];
      marginalTaxRatePct?: number;
      minBenefitToCostRatio?: number;
      washCooldownDays?: number;
      minPoolDepthMultiple?: number;
    };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Malformed JSON body." },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      typeof body.lotId !== "string" ||
      body.lotId.trim().length === 0
    ) {
      return NextResponse.json(
        { error: "Missing required lotId." },
        { status: 400 }
      );
    }

    if (body.lots !== undefined && !Array.isArray(body.lots)) {
      return NextResponse.json(
        { error: "lots must be an array when provided." },
        { status: 400 }
      );
    }

    const { snapshot } = await getActiveSnapshot({ refresh: false });
    const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
    const cooldowns = fs.existsSync(cdPath)
      ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
      : [];

    const lots =
      Array.isArray(body.lots) && body.lots.length > 0
        ? body.lots
        : buildDefaultPresetLots(snapshot);

    let summary;
    try {
      summary = evaluateHarvestPlan({
        lots,
        marginalTaxRatePct: body.marginalTaxRatePct,
        minBenefitToCostRatio: body.minBenefitToCostRatio,
        washCooldownDays: body.washCooldownDays,
        minPoolDepthMultiple: body.minPoolDepthMultiple,
        activeCooldowns: cooldowns,
        snapshot,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid harvest parameters." },
        { status: 400 }
      );
    }

    const target = summary.results.find((r) => r.id === body.lotId);

    if (!target || target.verdict !== "HARVEST") {
      return NextResponse.json(
        { error: "Selected lot is not eligible for HARVEST." },
        { status: 400 }
      );
    }

    dailyCount += 1;
    const execution = await executeDelegatedHarvestRehearsal(target);
    return NextResponse.json({
      evaluatedLot: target,
      execution,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Harvest execution failed" },
      { status: 500 }
    );
  }
}
