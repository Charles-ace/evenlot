import { LotInput, SnapshotData } from "./types";

export function buildDefaultPresetLots(snapshot: SnapshotData): LotInput[] {
  const jitoMaxDate = snapshot.history.JitoSOL.max2026?.dateUtc || "2026-01-18";
  const jitoLive = snapshot.assets.JitoSOL.priceUsd;
  const jitoSeries = snapshot.history.JitoSOL.series;
  const midCandidates = jitoSeries.filter(
    (p) => p.dateUtc !== jitoMaxDate && p.dateUtc >= "2026-07-01" && p.priceUsd >= jitoLive * 1.15
  );
  const jitoMidDate =
    midCandidates[Math.floor(midCandidates.length / 2)]?.dateUtc ||
    jitoSeries.find((p) => p.dateUtc !== jitoMaxDate && p.priceUsd >= jitoLive * 1.15)?.dateUtc ||
    "2026-09-01";

  const msolLive = snapshot.assets.mSOL.priceUsd;
  const msolShallow =
    snapshot.history.mSOL.series
      .filter((p) => p.priceUsd > msolLive)
      .sort((a, b) => a.priceUsd - b.priceUsd)[0]?.dateUtc || "2026-12-13";

  const bsolMaxDate = snapshot.history.bSOL.max2026?.dateUtc || "2026-01-14";
  const jitoMinDate = snapshot.history.JitoSOL.min2026?.dateUtc || "2026-06-26";

  const msolShallowQty = Math.max(100, Math.round(16192 / msolLive));

  return [
    {
      id: "lot-jito-peak",
      asset: "JitoSOL",
      acquiredDateUtc: jitoMaxDate,
      quantity: 25,
    },
    {
      id: "lot-jito-mid",
      asset: "JitoSOL",
      acquiredDateUtc: jitoMidDate,
      quantity: 40,
    },
    {
      id: "lot-msol-shallow",
      asset: "mSOL",
      acquiredDateUtc: msolShallow,
      quantity: msolShallowQty,
    },
    {
      id: "lot-bsol-cooldown",
      asset: "bSOL",
      acquiredDateUtc: bsolMaxDate,
      quantity: 30,
    },
    {
      id: "lot-jito-low",
      asset: "JitoSOL",
      acquiredDateUtc: jitoMinDate,
      quantity: 20,
    },
  ];
}
