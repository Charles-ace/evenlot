import { COINGECKO_ATTRIBUTION, TAX_DISCLAIMER } from "./config";
import { EvaluationSummary } from "./types";

export function escapeCsvCell(
  val: string | number | null | undefined
): string {
  let s = val == null ? "" : String(val);
  if (
    s.length > 0 &&
    /^[=+\-@\t\r]/.test(s) &&
    !/^-?\d+(\.\d+)?$/.test(s)
  ) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildForm8949Csv(summary: EvaluationSummary): string {
  const headers = [
    "Description of Property",
    "Date Acquired",
    "Date Sold (Rehearsal)",
    "Proceeds (USD)",
    "Cost Basis (USD)",
    "Gain or (Loss) (USD)",
    "Replacement Twin LST",
    "Jupiter Round-Trip (bps)",
    "CoinGecko Source Date",
    "Decision",
    "Disclaimer",
  ];

  const rehearsalDate = summary.serverUtcIso.slice(0, 10);
  const disclaimer = `${TAX_DISCLAIMER}. ${COINGECKO_ATTRIBUTION}.`;
  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const r of summary.results) {
    const proceeds = r.currentValueUsd.toFixed(2);
    const basis = r.costBasisUsd != null ? r.costBasisUsd.toFixed(2) : "";
    const gainLoss =
      r.costBasisUsd != null
        ? (r.currentValueUsd - r.costBasisUsd).toFixed(2)
        : "";
    const row = [
      `${r.quantity} ${r.asset}`,
      r.acquiredDateUtc,
      rehearsalDate,
      proceeds,
      basis,
      gainLoss,
      r.toAsset ?? "",
      r.citations?.roundTripBps ?? "",
      r.citations?.acquiredDateUtc ?? r.acquiredDateUtc,
      r.verdict,
      disclaimer,
    ];
    rows.push(row.map(escapeCsvCell).join(","));
  }

  return rows.join("\r\n") + "\r\n";
}
