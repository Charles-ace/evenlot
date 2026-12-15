import { COINGECKO_ATTRIBUTION, COINGECKO_IDS, SUPPORTED_LSTS, SupportedLst } from "./config";
import {
  CooldownEntry,
  EngineParams,
  EvaluatedLot,
  EvaluationSummary,
  JupiterRoundTripQuote,
  LotInput,
  SnapshotData,
} from "./types";

const BUCKETS = [500, 1000, 2500, 5000, 10000, 20000] as const;
const SOLANA_BASE_LAMPORTS = 10_000;

function clamp(val: number, min: number, max: number, name: string): number {
  if (!Number.isFinite(val) || val < min || val > max) {
    throw new Error(`Parameter ${name} must be between ${min} and ${max} (got ${val}).`);
  }
  return val;
}

function isWithinCooldown(
  asset: SupportedLst,
  cooldowns: CooldownEntry[],
  serverUtcMs: number,
  washCooldownDays: number
): boolean {
  const windowMs = washCooldownDays * 86400 * 1000;
  for (const cd of cooldowns) {
    if (cd.asset !== asset) continue;
    const rotatedMs = Date.parse(cd.lastRotatedUtc);
    if (!Number.isNaN(rotatedMs) && serverUtcMs - rotatedMs < windowMs) {
      return true;
    }
  }
  return false;
}

function selectBucket(usdValue: number): number | null {
  for (const b of BUCKETS) {
    if (usdValue <= b) return b;
  }
  return null;
}

function resolveAcquiredPrice(
  snapshot: SnapshotData,
  asset: SupportedLst,
  acquiredDateUtc: string
): number | null {
  const series = snapshot.history[asset]?.series || [];
  const exact = series.find((p) => p.dateUtc === acquiredDateUtc);
  if (exact) return exact.priceUsd;
  return null;
}

function isValidQuote(q: JupiterRoundTripQuote | undefined): q is JupiterRoundTripQuote {
  if (!q || !q.routeValid || q.errorCode != null || q.roundTripBps == null) {
    return false;
  }
  if (!q.inAmount || !q.leg1OutAmount || !q.leg2OutAmount) return false;
  try {
    return (
      BigInt(q.inAmount) > 0n &&
      BigInt(q.leg1OutAmount) > 0n &&
      BigInt(q.leg2OutAmount) > 0n
    );
  } catch {
    return false;
  }
}

const ALLOWED_ASSETS = new Set<string>(["JitoSOL", "mSOL", "bSOL"]);

function validateLotInput(lot: LotInput, serverUtcDate: string): void {
  if (!lot || typeof lot !== "object" || Array.isArray(lot)) {
    throw new Error("Each lot must be an object.");
  }
  if (
    typeof lot.id !== "string" ||
    lot.id.trim().length === 0 ||
    lot.id.length > 64 ||
    /^[=+\-@\t\r]/.test(lot.id)
  ) {
    throw new Error(
      "Lot id must be a non-empty string (<= 64 chars) without leading formula characters."
    );
  }
  if (typeof lot.asset !== "string" || !ALLOWED_ASSETS.has(lot.asset)) {
    throw new Error("Unsupported asset: must be JitoSOL, mSOL, or bSOL.");
  }
  if (
    typeof lot.quantity !== "number" ||
    !Number.isFinite(lot.quantity) ||
    lot.quantity <= 0
  ) {
    throw new Error(
      `Lot ${lot.id} quantity must be a finite number > 0.`
    );
  }
  if (
    typeof lot.acquiredDateUtc !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(lot.acquiredDateUtc)
  ) {
    throw new Error(
      `Lot ${lot.id} acquiredDateUtc must be a valid YYYY-MM-DD date.`
    );
  }
  const parsedDate = new Date(`${lot.acquiredDateUtc}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== lot.acquiredDateUtc
  ) {
    throw new Error(
      `Lot ${lot.id} acquiredDateUtc is not a valid calendar date.`
    );
  }
  if (lot.acquiredDateUtc > serverUtcDate) {
    throw new Error(
      `Lot ${lot.id} acquiredDateUtc (${lot.acquiredDateUtc}) cannot be in the future relative to ${serverUtcDate}.`
    );
  }
}

export function evaluateHarvestPlan(params: EngineParams): EvaluationSummary {
  const marginalTaxRatePct = clamp(
    params.marginalTaxRatePct ?? 25,
    5,
    50,
    "marginalTaxRatePct"
  );
  const minBenefitToCostRatio = clamp(
    params.minBenefitToCostRatio ?? 1.5,
    1,
    10,
    "minBenefitToCostRatio"
  );
  const washCooldownDays = clamp(
    params.washCooldownDays ?? 30,
    0,
    60,
    "washCooldownDays"
  );
  const minPoolDepthMultiple = clamp(
    params.minPoolDepthMultiple ?? 5,
    1,
    50,
    "minPoolDepthMultiple"
  );

  const { snapshot, activeCooldowns, lots } = params;
  if (!Array.isArray(lots)) {
    throw new Error("lots must be an array.");
  }
  if (lots.length > 500) {
    throw new Error("Maximum 500 lots per evaluation request.");
  }

  const serverUtcIso = snapshot.meta.serverUtcIso;
  const serverUtcDate = serverUtcIso.slice(0, 10);
  const serverUtcMs = Date.parse(serverUtcIso);
  const solPriceUsd = snapshot.assets.SOL.priceUsd;
  const networkFeeUsd = Number(
    ((SOLANA_BASE_LAMPORTS / 1_000_000_000) * solPriceUsd).toFixed(6)
  );

  const results: EvaluatedLot[] = [];

  for (const lot of lots) {
    validateLotInput(lot, serverUtcDate);
    const res = evaluateSingleLot(lot, {
      snapshot,
      activeCooldowns,
      serverUtcIso,
      serverUtcMs,
      marginalTaxRatePct,
      minBenefitToCostRatio,
      washCooldownDays,
      minPoolDepthMultiple,
      networkFeeUsd,
    });
    results.push(res);
  }

  const harvestable = results.filter((r) => r.verdict === "HARVEST");
  return {
    serverUtcIso,
    params: {
      marginalTaxRatePct,
      minBenefitToCostRatio,
      washCooldownDays,
      minPoolDepthMultiple,
    },
    results,
    totals: {
      harvestableLots: harvestable.length,
      totalRealizedLossUsd: Number(
        harvestable.reduce((s, r) => s + (r.realizedLossUsd || 0), 0).toFixed(2)
      ),
      totalEstimatedTaxSavingUsd: Number(
        harvestable.reduce((s, r) => s + (r.estimatedTaxSavingUsd || 0), 0).toFixed(2)
      ),
      totalSwitchCostUsd: Number(
        harvestable.reduce((s, r) => s + (r.totalSwitchCostUsd || 0), 0).toFixed(4)
      ),
      totalNetBenefitUsd: Number(
        harvestable.reduce((s, r) => s + (r.netBenefitUsd || 0), 0).toFixed(2)
      ),
    },
  };
}

function evaluateSingleLot(
  lot: LotInput,
  ctx: {
    snapshot: SnapshotData;
    activeCooldowns: CooldownEntry[];
    serverUtcIso: string;
    serverUtcMs: number;
    marginalTaxRatePct: number;
    minBenefitToCostRatio: number;
    washCooldownDays: number;
    minPoolDepthMultiple: number;
    networkFeeUsd: number;
  }
): EvaluatedLot {
  const {
    snapshot,
    activeCooldowns,
    serverUtcIso,
    serverUtcMs,
    marginalTaxRatePct,
    minBenefitToCostRatio,
    washCooldownDays,
    minPoolDepthMultiple,
    networkFeeUsd,
  } = ctx;

  const livePriceUsd = snapshot.assets[lot.asset].priceUsd;
  const currentValueUsd = Number((lot.quantity * livePriceUsd).toFixed(4));
  const coingeckoEndpoint = `/coins/${COINGECKO_IDS[lot.asset]}/market_chart/range`;

  const acquiredMs = Date.parse(`${lot.acquiredDateUtc}T00:00:00.000Z`);
  const ageDays = (serverUtcMs - acquiredMs) / (86400 * 1000);

  if (
    lot.overrideCostBasisUsd === undefined &&
    (Number.isNaN(acquiredMs) || ageDays > 365)
  ) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: null,
      verdict: "UNSUPPORTED_PRE_365D",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd: null,
      livePriceUsd,
      costBasisUsd: null,
      currentValueUsd,
      unrealizedPnlUsd: null,
      realizedLossUsd: null,
      estimatedTaxSavingUsd: null,
      networkFeeUsd,
      totalSwitchCostUsd: null,
      netBenefitUsd: null,
      benefitToCostMultiple: null,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins: [],
      reason: `Acquired date ${lot.acquiredDateUtc} is >365 days before ${serverUtcIso.slice(
        0,
        10
      )} (outside CoinGecko 365-day range window).`,
      citations: null,
    };
  }

  let acquiredPriceUsd = 0;
  let costBasisUsd = 0;
  if (lot.quantity <= 0) {
    throw new Error(`Lot ${lot.id} quantity must be > 0.`);
  }
  if (lot.overrideCostBasisUsd !== undefined) {
    costBasisUsd = Number(lot.overrideCostBasisUsd.toFixed(4));
    acquiredPriceUsd = Number((costBasisUsd / lot.quantity).toFixed(4));
  } else {
    const resolvedPrice = resolveAcquiredPrice(snapshot, lot.asset, lot.acquiredDateUtc);
    if (resolvedPrice == null) {
      return {
        id: lot.id,
        asset: lot.asset,
        fromAsset: lot.asset,
        toAsset: null,
        verdict: "UNSUPPORTED_PRE_365D",
        acquiredDateUtc: lot.acquiredDateUtc,
        quantity: lot.quantity,
        acquiredPriceUsd: null,
        livePriceUsd,
        costBasisUsd: null,
        currentValueUsd,
        unrealizedPnlUsd: null,
        realizedLossUsd: null,
        estimatedTaxSavingUsd: null,
        networkFeeUsd,
        totalSwitchCostUsd: null,
        netBenefitUsd: null,
        benefitToCostMultiple: null,
        harvestRawAmount: null,
        twinOutRawAmount: null,
        cooldownUntilUtc: null,
        skippedTwins: [],
        reason: `No CoinGecko daily price bar found for ${lot.asset} on ${lot.acquiredDateUtc}.`,
        citations: null,
      };
    }
    acquiredPriceUsd = resolvedPrice;
    costBasisUsd = Number((lot.quantity * acquiredPriceUsd).toFixed(4));
  }

  const unrealizedPnlUsd = Number((currentValueUsd - costBasisUsd).toFixed(4));

  if (currentValueUsd > 20000) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: null,
      verdict: "OVER_MAX_BUCKET",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd,
      livePriceUsd,
      costBasisUsd,
      currentValueUsd,
      unrealizedPnlUsd,
      realizedLossUsd: null,
      estimatedTaxSavingUsd: null,
      networkFeeUsd,
      totalSwitchCostUsd: null,
      netBenefitUsd: null,
      benefitToCostMultiple: null,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins: [],
      reason: `Current value $${currentValueUsd.toFixed(
        2
      )} exceeds max quoted Jupiter Swap v2 bucket ($20,000); no silent interpolation.`,
      citations: null,
    };
  }

  if (unrealizedPnlUsd >= 0) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: null,
      verdict: "HOLD_GAIN",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd,
      livePriceUsd,
      costBasisUsd,
      currentValueUsd,
      unrealizedPnlUsd,
      realizedLossUsd: 0,
      estimatedTaxSavingUsd: 0,
      networkFeeUsd,
      totalSwitchCostUsd: 0,
      netBenefitUsd: 0,
      benefitToCostMultiple: null,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins: [],
      reason: `Lot is at an unrealized gain (+$${unrealizedPnlUsd.toFixed(
        2
      )}) from ${lot.acquiredDateUtc} ($${acquiredPriceUsd.toFixed(
        2
      )} -> $${livePriceUsd.toFixed(2)}); hold.`,
      citations: null,
    };
  }

  const realizedLossUsd = Number(Math.abs(unrealizedPnlUsd).toFixed(4));
  const estimatedTaxSavingUsd = Number(
    (realizedLossUsd * (marginalTaxRatePct / 100)).toFixed(4)
  );

  // Check wash cooldown on source asset and candidate twins
  const skippedTwins: Array<{ asset: string; reason: string }> = [];
  const candidates = SUPPORTED_LSTS.filter((s) => s !== lot.asset);
  const nonCooldownTwins: SupportedLst[] = [];
  for (const twin of candidates) {
    if (isWithinCooldown(twin, activeCooldowns, serverUtcMs, washCooldownDays)) {
      skippedTwins.push({
        asset: twin,
        reason: `${washCooldownDays}d wash-sale cooldown active`,
      });
    } else {
      nonCooldownTwins.push(twin);
    }
  }

  if (
    isWithinCooldown(lot.asset, activeCooldowns, serverUtcMs, washCooldownDays) ||
    nonCooldownTwins.length === 0
  ) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: null,
      verdict: "SKIP_COOLDOWN",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd,
      livePriceUsd,
      costBasisUsd,
      currentValueUsd,
      unrealizedPnlUsd,
      realizedLossUsd,
      estimatedTaxSavingUsd,
      networkFeeUsd,
      totalSwitchCostUsd: null,
      netBenefitUsd: null,
      benefitToCostMultiple: null,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins,
      reason: `${lot.asset} or all candidate twins are inside the ${washCooldownDays}-day wash-sale cooldown window relative to ${serverUtcIso.slice(
        0,
        10
      )}.`,
      citations: null,
    };
  }

  // Check CoinGecko paired pool depth
  const deepTwins: SupportedLst[] = [];
  for (const twin of nonCooldownTwins) {
    const p = snapshot.pools[twin];
    if (!p || p.omitted || !p.topPoolAddress) {
      skippedTwins.push({
        asset: twin,
        reason: "omitted or missing CoinGecko top pool",
      });
    } else if (p.pairedLiquidityUsd < currentValueUsd * minPoolDepthMultiple) {
      skippedTwins.push({
        asset: twin,
        reason: `thin pool ($${p.pairedLiquidityUsd.toLocaleString()} < ${minPoolDepthMultiple}x lot)`,
      });
    } else {
      deepTwins.push(twin);
    }
  }

  if (deepTwins.length === 0) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: null,
      verdict: "SKIP_THIN_POOL",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd,
      livePriceUsd,
      costBasisUsd,
      currentValueUsd,
      unrealizedPnlUsd,
      realizedLossUsd,
      estimatedTaxSavingUsd,
      networkFeeUsd,
      totalSwitchCostUsd: null,
      netBenefitUsd: null,
      benefitToCostMultiple: null,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins,
      reason: `All non-cooled-down twin LSTs failed the CoinGecko paired pool depth floor (${minPoolDepthMultiple}x lot value = $${(
        currentValueUsd * minPoolDepthMultiple
      ).toFixed(2)}).`,
      citations: null,
    };
  }

  const bucketUsd = selectBucket(currentValueUsd)!;
  const routedTwins: Array<{
    twin: SupportedLst;
    quote: JupiterRoundTripQuote;
  }> = [];

  for (const twin of deepTwins) {
    const q = snapshot.jupiterQuotes.find(
      (jq) =>
        jq.fromAsset === lot.asset &&
        jq.toAsset === twin &&
        jq.usdBucket === bucketUsd
    );
    if (isValidQuote(q)) {
      routedTwins.push({ twin, quote: q });
    } else {
      skippedTwins.push({
        asset: twin,
        reason: `no valid Jupiter Swap v2 route at $${bucketUsd} bucket`,
      });
    }
  }

  if (routedTwins.length === 0) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: null,
      verdict: "SKIP_NO_ROUTE",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd,
      livePriceUsd,
      costBasisUsd,
      currentValueUsd,
      unrealizedPnlUsd,
      realizedLossUsd,
      estimatedTaxSavingUsd,
      networkFeeUsd,
      totalSwitchCostUsd: null,
      netBenefitUsd: null,
      benefitToCostMultiple: null,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins,
      reason: `No valid Jupiter Swap v2 round-trip route found at the $${bucketUsd} bucket for ${lot.asset}.`,
      citations: null,
    };
  }

  // Pick lowest roundTripBps
  routedTwins.sort(
    (a, b) => (a.quote.roundTripBps ?? Infinity) - (b.quote.roundTripBps ?? Infinity)
  );
  const best = routedTwins[0];
  const rtb = best.quote.roundTripBps!;
  const pool = snapshot.pools[best.twin];
  const totalSwitchCostUsd = Number(
    (currentValueUsd * (rtb / 10000) + networkFeeUsd).toFixed(4)
  );
  const netBenefitUsd = Number((estimatedTaxSavingUsd - totalSwitchCostUsd).toFixed(4));
  const benefitToCostMultiple =
    totalSwitchCostUsd > 0
      ? Number((estimatedTaxSavingUsd / totalSwitchCostUsd).toFixed(2))
      : null;

  const citations = {
    coingeckoAttribution: COINGECKO_ATTRIBUTION as "Data by Coingecko API",
    coingeckoEndpoint,
    acquiredDateUtc: lot.acquiredDateUtc,
    acquiredPriceUsd,
    livePriceUsd,
    twinTopPool: pool.topPoolAddress,
    twinPairedLiquidityUsd: pool.pairedLiquidityUsd,
    jupiterBucketUsd: bucketUsd,
    roundTripBps: rtb,
    leg1Router: best.quote.leg1Router,
    quotedAtUtc: best.quote.quotedAtUtc,
  };

  if (estimatedTaxSavingUsd <= totalSwitchCostUsd * minBenefitToCostRatio) {
    return {
      id: lot.id,
      asset: lot.asset,
      fromAsset: lot.asset,
      toAsset: best.twin,
      verdict: "SKIP_COST",
      acquiredDateUtc: lot.acquiredDateUtc,
      quantity: lot.quantity,
      acquiredPriceUsd,
      livePriceUsd,
      costBasisUsd,
      currentValueUsd,
      unrealizedPnlUsd,
      realizedLossUsd,
      estimatedTaxSavingUsd,
      networkFeeUsd,
      totalSwitchCostUsd,
      netBenefitUsd,
      benefitToCostMultiple,
      harvestRawAmount: null,
      twinOutRawAmount: null,
      cooldownUntilUtc: null,
      skippedTwins,
      reason: `Estimated tax saving ($${estimatedTaxSavingUsd.toFixed(
        4
      )}) does not exceed ${minBenefitToCostRatio}x switch cost ($${(
        totalSwitchCostUsd * minBenefitToCostRatio
      ).toFixed(4)} via ${best.twin} @ ${rtb} bps in $${bucketUsd} bucket).`,
      citations,
    };
  }

  const harvestRawBig = BigInt(Math.round(lot.quantity * 1_000_000_000));
  const twinOutRawBig =
    (harvestRawBig * BigInt(best.quote.leg1OutAmount!)) / BigInt(best.quote.inAmount);
  const cooldownUntilUtc = new Date(
    serverUtcMs + washCooldownDays * 86400 * 1000
  ).toISOString();

  return {
    id: lot.id,
    asset: lot.asset,
    fromAsset: lot.asset,
    toAsset: best.twin,
    verdict: "HARVEST",
    acquiredDateUtc: lot.acquiredDateUtc,
    quantity: lot.quantity,
    acquiredPriceUsd,
    livePriceUsd,
    costBasisUsd,
    currentValueUsd,
    unrealizedPnlUsd,
    realizedLossUsd,
    estimatedTaxSavingUsd,
    networkFeeUsd,
    totalSwitchCostUsd,
    netBenefitUsd,
    benefitToCostMultiple,
    harvestRawAmount: harvestRawBig.toString(),
    twinOutRawAmount: twinOutRawBig.toString(),
    cooldownUntilUtc,
    skippedTwins,
    reason: `Harvest $${realizedLossUsd.toFixed(2)} loss (${lot.acquiredDateUtc} $${acquiredPriceUsd.toFixed(
      2
    )} -> live $${livePriceUsd.toFixed(2)}) into ${best.twin} (paired pool $${pool.pairedLiquidityUsd.toLocaleString()} on ${pool.dex}); Jupiter $${bucketUsd} round-trip ${rtb} bps yields $${estimatedTaxSavingUsd.toFixed(
      2
    )} est. tax saving vs $${totalSwitchCostUsd.toFixed(4)} switch cost (${benefitToCostMultiple}x).`,
    citations,
  };
}
