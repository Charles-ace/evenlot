export const APP_NAME = "EVENLOT";
export const APP_TAGLINE = "LST-Only Automated Tax-Loss Harvesting Agent on Solana";
export const SUPPORTED_LSTS = ["JitoSOL", "mSOL", "bSOL"] as const;
export type SupportedLst = (typeof SUPPORTED_LSTS)[number];

export const COINGECKO_IDS = {
  SOL: "solana",
  JitoSOL: "jito-staked-sol",
  mSOL: "msol",
  bSOL: "blazestake-staked-sol",
} as const;

export const COINGECKO_ATTRIBUTION = "Data by Coingecko API";
export const TAX_DISCLAIMER = "Informational only - not tax advice";
