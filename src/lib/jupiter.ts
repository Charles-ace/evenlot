import { loadRepoEnv } from "./env";

export async function fetchJupiterOrderQuote(params: {
  inputMint: string;
  outputMint: string;
  amount: string;
}): Promise<{ status: number; quotedAtUtc: string; data: Record<string, unknown> }> {
  loadRepoEnv();
  const jupKey = (process.env.JUPITER_API_KEY || "").trim();
  const url = `https://api.jup.ag/swap/v2/order?inputMint=${encodeURIComponent(
    params.inputMint
  )}&outputMint=${encodeURIComponent(params.outputMint)}&amount=${encodeURIComponent(
    params.amount
  )}`;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (jupKey) headers["x-api-key"] = jupKey;

  const res = await fetch(url, { headers });
  const dateHdr = res.headers.get("date");
  const quotedAtUtc = dateHdr
    ? new Date(Date.parse(dateHdr)).toISOString()
    : new Date().toISOString();
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, quotedAtUtc, data };
}
