import { SupportedLst } from "./config";

export interface AssetInfo {
  symbol: string;
  coingeckoId: string;
  mint: string | null;
  priceUsd: number;
  change24hPct: number | null;
  change30dPct: number | null;
  change1yPct: number | null;
}

export interface PricePoint {
  dateUtc: string;
  priceUsd: number;
}

export interface LstHistory {
  series: PricePoint[];
  min2026: PricePoint | null;
  max2026: PricePoint | null;
  drawdownFromHighPct: number | null;
}

export interface PoolDepth {
  mint: string;
  omitted: boolean;
  topPoolAddress: string | null;
  dex: string | null;
  quoteSymbol: string | null;
  baseLiquidityUsd: number;
  quoteLiquidityUsd: number;
  pairedLiquidityUsd: number;
}

export interface JupiterRoundTripQuote {
  fromAsset: SupportedLst;
  toAsset: SupportedLst;
  usdBucket: number;
  quotedAtUtc: string;
  inAmount: string;
  leg1OutAmount: string | null;
  leg2OutAmount: string | null;
  leg1Router: string | null;
  leg2Router: string | null;
  roundTripBps: number | null;
  oneWayImpliedBps: number | null;
  errorCode: number | string | null;
  routeValid: boolean;
}

export interface SnapshotData {
  meta: {
    keyMode: "DEMO" | "PRO" | string;
    coingeckoBaseUrl: string;
    serverDate: string;
    serverUtcIso: string;
    localClockUtc: string;
    httpLog: Array<{ endpoint: string; status: number }>;
  };
  assets: Record<"SOL" | SupportedLst, AssetInfo>;
  history: Record<SupportedLst, LstHistory>;
  pools: Record<SupportedLst, PoolDepth>;
  jupiterQuotes: JupiterRoundTripQuote[];
}

export interface LotInput {
  id: string;
  asset: SupportedLst;
  acquiredDateUtc: string;
  quantity: number;
  overrideCostBasisUsd?: number;
}

export interface CooldownEntry {
  asset: SupportedLst;
  lastRotatedUtc: string;
  cooldownUntilUtc: string;
  reason?: string;
}

export interface EngineParams {
  lots: LotInput[];
  marginalTaxRatePct?: number;
  minBenefitToCostRatio?: number;
  washCooldownDays?: number;
  minPoolDepthMultiple?: number;
  activeCooldowns: CooldownEntry[];
  snapshot: SnapshotData;
}

export type HarvestVerdict =
  | "HARVEST"
  | "HOLD_GAIN"
  | "SKIP_COOLDOWN"
  | "SKIP_THIN_POOL"
  | "SKIP_NO_ROUTE"
  | "SKIP_COST"
  | "OVER_MAX_BUCKET"
  | "UNSUPPORTED_PRE_365D";

export interface HarvestCitations {
  coingeckoAttribution: "Data by Coingecko API";
  coingeckoEndpoint: string;
  acquiredDateUtc: string;
  acquiredPriceUsd: number;
  livePriceUsd: number;
  twinTopPool: string | null;
  twinPairedLiquidityUsd: number | null;
  jupiterBucketUsd: number | null;
  roundTripBps: number | null;
  leg1Router: string | null;
  quotedAtUtc: string | null;
}

export interface EvaluatedLot {
  id: string;
  asset: SupportedLst;
  fromAsset: SupportedLst;
  toAsset: SupportedLst | null;
  verdict: HarvestVerdict;
  acquiredDateUtc: string;
  quantity: number;
  acquiredPriceUsd: number | null;
  livePriceUsd: number;
  costBasisUsd: number | null;
  currentValueUsd: number;
  unrealizedPnlUsd: number | null;
  realizedLossUsd: number | null;
  estimatedTaxSavingUsd: number | null;
  networkFeeUsd: number;
  totalSwitchCostUsd: number | null;
  netBenefitUsd: number | null;
  benefitToCostMultiple: number | null;
  harvestRawAmount: string | null;
  twinOutRawAmount: string | null;
  cooldownUntilUtc: string | null;
  skippedTwins: Array<{ asset: string; reason: string }>;
  reason: string;
  citations: HarvestCitations | null;
}

export interface EvaluationSummary {
  serverUtcIso: string;
  params: {
    marginalTaxRatePct: number;
    minBenefitToCostRatio: number;
    washCooldownDays: number;
    minPoolDepthMultiple: number;
  };
  results: EvaluatedLot[];
  totals: {
    harvestableLots: number;
    totalRealizedLossUsd: number;
    totalEstimatedTaxSavingUsd: number;
    totalSwitchCostUsd: number;
    totalNetBenefitUsd: number;
  };
}
