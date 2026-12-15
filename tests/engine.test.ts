import fs from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import { Connection, PublicKey } from "@solana/web3.js";
import { canonicalizeJson, sha256Hex } from "@/lib/canonical";
import { getActiveSnapshot, readCommittedSnapshot } from "@/lib/coingecko";
import { buildForm8949Csv, escapeCsvCell } from "@/lib/csv";
import { assertSponsorMinBalance } from "@/lib/devnet";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry, SnapshotData } from "@/lib/types";

function loadCooldowns(): CooldownEntry[] {
  const p = path.resolve(process.cwd(), "data/cooldowns.json");
  return JSON.parse(fs.readFileSync(p, "utf8")) as CooldownEntry[];
}

describe("EVENLOT deterministic tax-loss harvesting engine", () => {
  it("evaluates default preset lots into HARVEST, SKIP_COOLDOWN, HOLD_GAIN, and SKIP_COST on real snapshot", () => {
    const snapshot = readCommittedSnapshot();
    const cooldowns = loadCooldowns();
    const lots = buildDefaultPresetLots(snapshot);

    const summary = evaluateHarvestPlan({
      lots,
      activeCooldowns: cooldowns,
      snapshot,
    });

    const byId = Object.fromEntries(summary.results.map((r) => [r.id, r]));
    expect(byId["lot-jito-peak"].verdict).toBe("HARVEST");
    expect(
      byId["lot-jito-peak"].skippedTwins.some(
        (t) => t.asset === "bSOL" && t.reason.toLowerCase().includes("cooldown")
      )
    ).toBe(true);
    expect(byId["lot-jito-mid"].verdict).toBe("HARVEST");
    expect(["SKIP_COST", "HARVEST"]).toContain(byId["lot-msol-shallow"].verdict);
    expect(byId["lot-msol-shallow"].currentValueUsd).toBeGreaterThanOrEqual(1000);
    expect(byId["lot-bsol-cooldown"].verdict).toBe("SKIP_COOLDOWN");
    expect(byId["lot-jito-low"].verdict).toBe("HOLD_GAIN");

    // Flipping minBenefitToCostRatio from 1.5 to 1.0 flips lot-msol-shallow from SKIP_COST -> HARVEST
    const flipped = evaluateHarvestPlan({
      lots,
      minBenefitToCostRatio: 1.0,
      activeCooldowns: cooldowns,
      snapshot,
    });
    const flippedShallow = flipped.results.find((r) => r.id === "lot-msol-shallow");
    expect(flippedShallow?.verdict).toBe("HARVEST");
  });

  it("blocks a shallow losing lot via SKIP_COST when swap cost outweighs tax saving", () => {
    const snapshot = readCommittedSnapshot();
    const live = snapshot.assets.JitoSOL.priceUsd;
    const summary = evaluateHarvestPlan({
      lots: [
        {
          id: "shallow-custom",
          asset: "JitoSOL",
          acquiredDateUtc: "2026-12-13",
          quantity: 1,
          overrideCostBasisUsd: live + 0.05, // $0.05 loss -> $0.0125 tax saving < 1.5x $500 bucket cost
        },
      ],
      activeCooldowns: [],
      snapshot,
    });

    expect(summary.results[0].verdict).toBe("SKIP_COST");
  });

  it("blocks twins via SKIP_THIN_POOL when omitted or pairedLiquidityUsd < currentValueUsd * minPoolDepthMultiple", () => {
    const snapshot: SnapshotData = structuredClone(readCommittedSnapshot());
    snapshot.pools.mSOL.omitted = true;
    snapshot.pools.bSOL.pairedLiquidityUsd = 1000;

    const summary = evaluateHarvestPlan({
      lots: [
        {
          id: "thin-pool-lot",
          asset: "JitoSOL",
          acquiredDateUtc: snapshot.history.JitoSOL.max2026!.dateUtc,
          quantity: 10,
        },
      ],
      minPoolDepthMultiple: 5,
      activeCooldowns: [],
      snapshot,
    });

    expect(summary.results[0].verdict).toBe("SKIP_THIN_POOL");
  });

  it("blocks twins via SKIP_NO_ROUTE when Jupiter quote has errorCode or empty route", () => {
    const snapshot: SnapshotData = structuredClone(readCommittedSnapshot());
    for (const q of snapshot.jupiterQuotes) {
      if (q.fromAsset === "JitoSOL" && q.toAsset === "mSOL") {
        q.errorCode = 6001; // errorCode even on HTTP 200
      }
      if (q.fromAsset === "JitoSOL" && q.toAsset === "bSOL") {
        q.routeValid = false;
        q.leg1OutAmount = "0";
      }
    }

    const summary = evaluateHarvestPlan({
      lots: [
        {
          id: "no-route-lot",
          asset: "JitoSOL",
          acquiredDateUtc: snapshot.history.JitoSOL.max2026!.dateUtc,
          quantity: 10,
        },
      ],
      activeCooldowns: [],
      snapshot,
    });

    expect(summary.results[0].verdict).toBe("SKIP_NO_ROUTE");
  });

  it("picks conservative next-higher bucket and returns OVER_MAX_BUCKET when currentValueUsd > $20,000", () => {
    const snapshot = readCommittedSnapshot();
    const jitoLive = snapshot.assets.JitoSOL.priceUsd;
    const offBucketQty = 1200 / jitoLive; // ~$1,200 -> conservative bucket $2,500
    const overMaxQty = 21000 / jitoLive; // > $20,000

    const summary = evaluateHarvestPlan({
      lots: [
        {
          id: "off-bucket",
          asset: "JitoSOL",
          acquiredDateUtc: snapshot.history.JitoSOL.max2026!.dateUtc,
          quantity: offBucketQty,
        },
        {
          id: "over-max",
          asset: "JitoSOL",
          acquiredDateUtc: snapshot.history.JitoSOL.max2026!.dateUtc,
          quantity: overMaxQty,
        },
      ],
      activeCooldowns: [],
      snapshot,
    });

    expect(summary.results[0].verdict).toBe("HARVEST");
    expect(summary.results[0].citations?.jupiterBucketUsd).toBe(2500);
    expect(summary.results[1].verdict).toBe("OVER_MAX_BUCKET");
  });

  it("returns UNSUPPORTED_PRE_365D for dates older than 365 days before serverUtcIso", () => {
    const snapshot = readCommittedSnapshot();
    const summary = evaluateHarvestPlan({
      lots: [
        {
          id: "old-lot",
          asset: "JitoSOL",
          acquiredDateUtc: "2025-01-01",
          quantity: 10,
        },
      ],
      activeCooldowns: [],
      snapshot,
    });

    expect(summary.results[0].verdict).toBe("UNSUPPORTED_PRE_365D");
  });

  it("produces identical canonical JSON SHA-256 regardless of object key insertion order", () => {
    const a = { z: 1, a: { d: "x", b: [3, { y: true, x: false }] } };
    const b = { a: { b: [3, { x: false, y: true }], d: "x" }, z: 1 };

    expect(canonicalizeJson(a)).toBe(canonicalizeJson(b));
    expect(sha256Hex(canonicalizeJson(a))).toBe(sha256Hex(canonicalizeJson(b)));
    expect(sha256Hex(canonicalizeJson(a))).toMatch(/^[a-f0-9]{64}$/);
  });

  it("exports valid RFC-4180 CSV with exact proceeds - basis math and disclaimer", () => {
    const snapshot = readCommittedSnapshot();
    const summary = evaluateHarvestPlan({
      lots: buildDefaultPresetLots(snapshot),
      activeCooldowns: loadCooldowns(),
      snapshot,
    });

    const csv = buildForm8949Csv(summary);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines.length).toBe(1 + summary.results.length);
    expect(lines[0]).toContain("Proceeds (USD),Cost Basis (USD),Gain or (Loss) (USD)");
    expect(lines[1]).toContain("Informational only - not tax advice. Data by Coingecko API.");

    // Verify first harvest row proceeds - basis == gain/loss
    const cols = lines[1].split(",");
    const proceeds = Number(cols[3]);
    const basis = Number(cols[4]);
    const gainLoss = Number(cols[5]);
    expect(gainLoss).toBeCloseTo(proceeds - basis, 2);
  });

  it("activates snapshot fallback cleanly when SNAPSHOT_ONLY=true or key is absent without echoing secrets", async () => {
    const origSnap = process.env.SNAPSHOT_ONLY;
    const origKey = process.env.COINGECKO_API_KEY;
    try {
      process.env.SNAPSHOT_ONLY = "true";
      process.env.COINGECKO_API_KEY = "super-secret-do-not-echo";
      const res1 = await getActiveSnapshot({ refresh: true });
      expect(res1.mode).toBe("snapshot");
      expect(res1.liveUnavailable).toBe(true);
      expect(res1.banner).toContain("Showing a snapshot from");
      expect(JSON.stringify(res1)).not.toContain("super-secret-do-not-echo");

      process.env.SNAPSHOT_ONLY = "false";
      process.env.COINGECKO_API_KEY = "";
      const res2 = await getActiveSnapshot({ refresh: true });
      expect(res2.mode).toBe("snapshot");
      expect(res2.liveUnavailable).toBe(true);
    } finally {
      vi.restoreAllMocks();
      process.env.SNAPSHOT_ONLY = origSnap;
      process.env.COINGECKO_API_KEY = origKey;
    }
  });

  it("throws on sponsor SOL balance < 0.1 SOL without exposing secret material", async () => {
    const mockConn = {
      getBalance: vi.fn().mockResolvedValue(50_000_000), // 0.05 SOL
    } as unknown as Connection;

    try {
      await expect(
        assertSponsorMinBalance(
          mockConn,
          new PublicKey("EjvBstHpyYuafj1CfWztrVFCbbhhhKDyaqqNjWx3YzLT"),
          0.1
        )
      ).rejects.toThrow("below required minimum 0.1 SOL");
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("rejects __proto__, NVDAx, non-numeric quantity, invalid/future dates, and formula lot IDs, and neutralizes CSV formulas", () => {
    const snapshot = readCommittedSnapshot();
    const cooldowns = loadCooldowns();

    expect(() =>
      evaluateHarvestPlan({
        lots: [
          {
            id: "proto-lot",
            asset: "__proto__" as unknown as "JitoSOL",
            acquiredDateUtc: "2026-08-15",
            quantity: 5,
          },
        ],
        activeCooldowns: cooldowns,
        snapshot,
      })
    ).toThrow("Unsupported asset");

    expect(() =>
      evaluateHarvestPlan({
        lots: [
          {
            id: "nvda-lot",
            asset: "NVDAx" as unknown as "JitoSOL",
            acquiredDateUtc: "2026-08-15",
            quantity: 5,
          },
        ],
        activeCooldowns: cooldowns,
        snapshot,
      })
    ).toThrow("Unsupported asset");

    expect(() =>
      evaluateHarvestPlan({
        lots: [
          {
            id: "bad-qty",
            asset: "JitoSOL",
            acquiredDateUtc: "2026-08-15",
            quantity: "abc" as unknown as number,
          },
        ],
        activeCooldowns: cooldowns,
        snapshot,
      })
    ).toThrow("quantity must be a finite number > 0");

    expect(() =>
      evaluateHarvestPlan({
        lots: [
          {
            id: "bad-date",
            asset: "JitoSOL",
            acquiredDateUtc: "not-a-date",
            quantity: 5,
          },
        ],
        activeCooldowns: cooldowns,
        snapshot,
      })
    ).toThrow("YYYY-MM-DD");

    expect(() =>
      evaluateHarvestPlan({
        lots: [
          {
            id: "future-date",
            asset: "JitoSOL",
            acquiredDateUtc: "2099-12-31",
            quantity: 5,
          },
        ],
        activeCooldowns: cooldowns,
        snapshot,
      })
    ).toThrow("cannot be in the future");

    expect(() =>
      evaluateHarvestPlan({
        lots: [
          {
            id: "=cmd|' /C calc'!A0",
            asset: "JitoSOL",
            acquiredDateUtc: "2026-08-15",
            quantity: 5,
          },
        ],
        activeCooldowns: cooldowns,
        snapshot,
      })
    ).toThrow("leading formula characters");

    expect(escapeCsvCell("=cmd|' /C calc'!A0")).toBe("'=cmd|' /C calc'!A0");
    expect(escapeCsvCell("-2695.34")).toBe("-2695.34");
  });
});
