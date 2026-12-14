import fs from "fs";
import path from "path";

function loadEnv() {
  for (const fname of [".env.local", ".env"]) {
    const fpath = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(fpath)) continue;
    for (const raw of fs.readFileSync(fpath, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const k = line.slice(0, eq).trim();
      let v = line.slice(eq + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

loadEnv();

const CG_BASE = (process.env.COINGECKO_BASE_URL || "").trim().replace(/\/+$/, "");
const CG_HEADER = (process.env.COINGECKO_KEY_HEADER || "").trim();
const CG_KEY = (process.env.COINGECKO_API_KEY || "").trim();
const JUP_KEY = (process.env.JUPITER_API_KEY || "").trim();

if (!CG_BASE || !CG_HEADER || !CG_KEY) {
  console.error("FAIL: Missing COINGECKO_BASE_URL, COINGECKO_KEY_HEADER, or COINGECKO_API_KEY");
  process.exit(1);
}

const keyMode = new URL(CG_BASE).hostname.toLowerCase().startsWith("pro-api.")
  ? "PRO"
  : "DEMO";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastCgAt = 0;
let lastJupAt = 0;
let jupClockOffsetMs = 0;
const httpLog = [];

async function cgGet(apiPath) {
  let attempt = 0;
  while (true) {
    const wait = 850 - (Date.now() - lastCgAt);
    if (wait > 0) await sleep(wait);
    lastCgAt = Date.now();

    const res = await fetch(`${CG_BASE}${apiPath}`, {
      headers: {
        Accept: "application/json",
        [CG_HEADER]: CG_KEY,
      },
    });

    if (res.status === 429 && attempt < 4) {
      const ra = Number(res.headers.get("retry-after") || "0");
      const backoff = Math.min(65000, Math.max((ra + 1) * 1000, 1500 * 2 ** attempt));
      attempt += 1;
      await sleep(backoff);
      continue;
    }

    const bodyText = await res.text();
    let json = null;
    try {
      json = JSON.parse(bodyText);
    } catch {
      json = { raw: bodyText.slice(0, 300) };
    }
    httpLog.push({ endpoint: apiPath.split("?")[0], status: res.status });
    return { status: res.status, headers: res.headers, data: json };
  }
}

async function jupOrder(inputMint, outputMint, amountStr) {
  let attempt = 0;
  while (true) {
    const wait = 1150 - (Date.now() - lastJupAt);
    if (wait > 0) await sleep(wait);
    lastJupAt = Date.now();

    const url = `https://api.jup.ag/swap/v2/order?inputMint=${encodeURIComponent(
      inputMint
    )}&outputMint=${encodeURIComponent(outputMint)}&amount=${encodeURIComponent(amountStr)}`;

    const headers = { Accept: "application/json" };
    if (JUP_KEY) headers["x-api-key"] = JUP_KEY;

    const res = await fetch(url, { headers });
    const dateHdr = res.headers.get("date");
    if (dateHdr) {
      const parsedDate = Date.parse(dateHdr);
      if (!Number.isNaN(parsedDate)) {
        jupClockOffsetMs = parsedDate - Date.now();
      }
    }

    const rem = Number(res.headers.get("x-ratelimit-remaining") ?? "99");
    const resetSec = Number(res.headers.get("x-ratelimit-reset") ?? "0");
    if (rem <= 2 && resetSec > 0) {
      const sleepMs = Math.max(
        0,
        Math.min(65000, resetSec * 1000 - (Date.now() + jupClockOffsetMs) + 300)
      );
      if (sleepMs > 0) await sleep(sleepMs);
    }

    if (res.status === 429 && attempt < 4) {
      attempt += 1;
      await sleep(Math.min(65000, 2000 * 2 ** attempt));
      continue;
    }

    const bodyText = await res.text();
    let data = null;
    try {
      data = JSON.parse(bodyText);
    } catch {
      data = { raw: bodyText.slice(0, 300) };
    }
    const quotedAtUtc = dateHdr ? new Date(Date.parse(dateHdr)).toISOString() : new Date().toISOString();
    return { status: res.status, quotedAtUtc, data };
  }
}

async function main() {
  // 1. Ping first to anchor canonical serverUtcIso
  const ping = await cgGet("/ping");
  if (ping.status !== 200) {
    console.error(`FAIL: /ping returned HTTP ${ping.status}`);
    process.exit(1);
  }
  const serverDate = ping.headers.get("date");
  if (!serverDate) {
    console.error("FAIL: /ping missing HTTP Date header");
    process.exit(1);
  }
  const serverUtcIso = new Date(Date.parse(serverDate)).toISOString();
  const localClockUtc = new Date().toISOString();
  const toEpoch = Math.floor(Date.parse(serverUtcIso) / 1000);
  const fromEpoch = Math.max(1767225600, toEpoch - 364 * 86400);

  // 2. Fetch live coin data
  const coinIds = {
    SOL: "solana",
    JitoSOL: "jito-staked-sol",
    mSOL: "msol",
    bSOL: "blazestake-staked-sol",
  };
  const assets = {};
  for (const [symbol, id] of Object.entries(coinIds)) {
    const r = await cgGet(
      `/coins/${id}?localization=false&tickers=false&community_data=false&developer_data=false`
    );
    if (r.status !== 200) {
      console.error(`FAIL: /coins/${id} returned HTTP ${r.status}`);
      process.exit(1);
    }
    const md = r.data.market_data || {};
    assets[symbol] = {
      symbol,
      coingeckoId: id,
      mint: (r.data.platforms && r.data.platforms.solana) || null,
      priceUsd: md.current_price?.usd ?? null,
      change24hPct: md.price_change_percentage_24h ?? null,
      change30dPct: md.price_change_percentage_30d ?? null,
      change1yPct: md.price_change_percentage_1y ?? null,
    };
  }

  // 3. Fetch 2026 daily USD history for JitoSOL, mSOL, bSOL
  const history = {};
  for (const symbol of ["JitoSOL", "mSOL", "bSOL"]) {
    const id = coinIds[symbol];
    const r = await cgGet(
      `/coins/${id}/market_chart/range?vs_currency=usd&from=${fromEpoch}&to=${toEpoch}`
    );
    if (r.status !== 200) {
      console.error(`FAIL: /coins/${id}/market_chart/range returned HTTP ${r.status}`);
      process.exit(1);
    }
    const byDate = new Map();
    for (const [tsMs, priceUsd] of r.data.prices || []) {
      const dateUtc = new Date(tsMs).toISOString().slice(0, 10);
      byDate.set(dateUtc, Number(priceUsd));
    }
    const series = Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dateUtc, priceUsd]) => ({ dateUtc, priceUsd }));

    let min2026 = null;
    let max2026 = null;
    for (const pt of series) {
      if (!min2026 || pt.priceUsd < min2026.priceUsd) min2026 = pt;
      if (!max2026 || pt.priceUsd > max2026.priceUsd) max2026 = pt;
    }
    const curPrice = assets[symbol].priceUsd;
    const drawdownFromHighPct =
      max2026 && curPrice != null
        ? Number((((curPrice - max2026.priceUsd) / max2026.priceUsd) * 100).toFixed(4))
        : null;

    history[symbol] = {
      series,
      min2026,
      max2026,
      drawdownFromHighPct,
    };
  }

  // 4. Fetch paired onchain pool depth via tokens/multi
  const lstSymbols = ["JitoSOL", "mSOL", "bSOL"];
  const requestedMints = lstSymbols.map((s) => assets[s].mint);
  const tm = await cgGet(
    `/onchain/networks/solana/tokens/multi/${requestedMints.join(",")}?include=top_pools&include_composition=true`
  );
  if (tm.status === 400 || tm.status === 401 || tm.status === 403 || tm.status !== 200) {
    console.error(`FAIL: /onchain/networks/solana/tokens/multi returned HTTP ${tm.status}`);
    process.exit(1);
  }

  const includedPools = new Map();
  for (const inc of tm.data.included || []) {
    if (inc.type === "pool") {
      includedPools.set(inc.id, inc);
    }
  }
  const returnedByAddr = new Map();
  for (const item of tm.data.data || []) {
    const addr = item.attributes?.address;
    if (addr) returnedByAddr.set(addr, item);
  }

  const pools = {};
  for (const symbol of lstSymbols) {
    const mint = assets[symbol].mint;
    const item = returnedByAddr.get(mint);
    if (!item) {
      pools[symbol] = {
        mint,
        omitted: true,
        topPoolAddress: null,
        dex: null,
        quoteSymbol: null,
        baseLiquidityUsd: 0,
        quoteLiquidityUsd: 0,
        pairedLiquidityUsd: 0,
      };
      continue;
    }

    const relPools = item.relationships?.top_pools?.data || [];
    let bestPool = null;
    for (const pr of relPools) {
      const pObj = includedPools.get(pr.id);
      if (!pObj) continue;
      const pa = pObj.attributes || {};
      const baseLiq = Number(pa.base_token_liquidity_usd ?? 0);
      const quoteLiq = Number(pa.quote_token_liquidity_usd ?? 0);
      const paired = baseLiq + quoteLiq;
      if (!bestPool || paired > bestPool.pairedLiquidityUsd) {
        const pairName = String(pa.name || "");
        const parts = pairName.split("/").map((x) => x.trim());
        const quoteSymbol =
          parts.length === 2
            ? parts[0].toLowerCase() === symbol.toLowerCase()
              ? parts[1]
              : parts[0]
            : null;
        bestPool = {
          mint,
          omitted: false,
          topPoolAddress: pa.address || String(pr.id).replace(/^solana_/, ""),
          dex: pObj.relationships?.dex?.data?.id || null,
          quoteSymbol,
          baseLiquidityUsd: Number(baseLiq.toFixed(2)),
          quoteLiquidityUsd: Number(quoteLiq.toFixed(2)),
          pairedLiquidityUsd: Number(paired.toFixed(2)),
        };
      }
    }

    pools[symbol] =
      bestPool || {
        mint,
        omitted: false,
        topPoolAddress: null,
        dex: null,
        quoteSymbol: null,
        baseLiquidityUsd: 0,
        quoteLiquidityUsd: 0,
        pairedLiquidityUsd: 0,
      };
  }

  // 5. Jupiter Swap v2 round-trip quotes
  const buckets = [500, 1000, 2500, 5000, 10000, 20000];
  const pairs = [
    ["JitoSOL", "mSOL"],
    ["JitoSOL", "bSOL"],
    ["mSOL", "JitoSOL"],
    ["bSOL", "JitoSOL"],
  ];

  const jupiterQuotes = [];
  for (const [fromAsset, toAsset] of pairs) {
    const fromMint = assets[fromAsset].mint;
    const toMint = assets[toAsset].mint;
    const fromPrice = assets[fromAsset].priceUsd;

    for (const usdBucket of buckets) {
      const inBig = BigInt(Math.round((usdBucket / fromPrice) * 1e9));
      const leg1 = await jupOrder(fromMint, toMint, inBig.toString());
      const leg1Err = leg1.data?.errorCode ?? null;
      const leg1OutStr = leg1.data?.outAmount ? String(leg1.data.outAmount) : null;
      const leg1Route = Array.isArray(leg1.data?.routePlan) ? leg1.data.routePlan : [];
      const leg1Router =
        leg1.data?.router ||
        leg1Route.map((r) => r.swapInfo?.label).filter(Boolean).join("+") ||
        null;

      let leg2OutStr = null;
      let leg2Err = null;
      let leg2Router = null;
      let leg2Route = [];
      let quotedAtUtc = leg1.quotedAtUtc;
      let leg2Status = null;

      if (leg1.status === 200 && leg1Err == null && leg1OutStr && leg1Route.length > 0) {
        const leg2 = await jupOrder(toMint, fromMint, leg1OutStr);
        leg2Status = leg2.status;
        quotedAtUtc = leg2.quotedAtUtc;
        leg2Err = leg2.data?.errorCode ?? null;
        leg2OutStr = leg2.data?.outAmount ? String(leg2.data.outAmount) : null;
        leg2Route = Array.isArray(leg2.data?.routePlan) ? leg2.data.routePlan : [];
        leg2Router =
          leg2.data?.router ||
          leg2Route.map((r) => r.swapInfo?.label).filter(Boolean).join("+") ||
          null;
      }

      const routeValid =
        leg1.status === 200 &&
        leg2Status === 200 &&
        leg1Err == null &&
        leg2Err == null &&
        leg1OutStr != null &&
        leg2OutStr != null &&
        leg1Route.length > 0 &&
        leg2Route.length > 0 &&
        BigInt(leg1OutStr) > 0n &&
        BigInt(leg2OutStr) > 0n;

      let roundTripBps = null;
      let oneWayImpliedBps = null;
      if (routeValid) {
        const leg2Big = BigInt(leg2OutStr);
        roundTripBps = Number(((inBig - leg2Big) * 100000000n) / inBig) / 10000;
        oneWayImpliedBps = Number((roundTripBps / 2).toFixed(4));
      }

      jupiterQuotes.push({
        fromAsset,
        toAsset,
        usdBucket,
        quotedAtUtc,
        inAmount: inBig.toString(),
        leg1OutAmount: leg1OutStr,
        leg2OutAmount: leg2OutStr,
        leg1Router,
        leg2Router,
        roundTripBps,
        oneWayImpliedBps,
        errorCode: leg1Err ?? leg2Err ?? (leg1.status !== 200 ? leg1.status : leg2Status !== 200 ? leg2Status : null),
        routeValid,
      });
    }
  }

  const snapshot = {
    meta: {
      keyMode,
      coingeckoBaseUrl: CG_BASE,
      serverDate,
      serverUtcIso,
      localClockUtc,
      httpLog,
    },
    assets,
    history,
    pools,
    jupiterQuotes,
  };

  fs.mkdirSync(path.resolve(process.cwd(), "data/snapshots"), { recursive: true });
  fs.writeFileSync(
    path.resolve(process.cwd(), "data/snapshots/latest.json"),
    JSON.stringify(snapshot, null, 2) + "\n",
    "utf8"
  );

  // Initialize data/cooldowns.json (10 days before serverUtcIso)
  const tenDaysAgo = new Date(Date.parse(serverUtcIso) - 10 * 86400 * 1000).toISOString();
  const thirtyDaysFromThen = new Date(Date.parse(tenDaysAgo) + 30 * 86400 * 1000).toISOString();
  const cooldowns = [
    {
      asset: "bSOL",
      lastRotatedUtc: tenDaysAgo,
      cooldownUntilUtc: thirtyDaysFromThen,
      reason: "Prior tax-lot rotation into JitoSOL (10 days ago)",
    },
  ];
  fs.writeFileSync(
    path.resolve(process.cwd(), "data/cooldowns.json"),
    JSON.stringify(cooldowns, null, 2) + "\n",
    "utf8"
  );

  // Initialize data/decision-log.json
  const decisionLog = [
    {
      id: `snapshot-${toEpoch}`,
      type: "SNAPSHOT_REFRESH",
      timestampUtc: serverUtcIso,
      keyMode,
      coingeckoAttribution: "Data by Coingecko API",
      summary: `Refreshed live CoinGecko (${keyMode}) + Jupiter Swap v2 snapshot for SOL, JitoSOL, mSOL, bSOL.`,
    },
  ];
  fs.writeFileSync(
    path.resolve(process.cwd(), "data/decision-log.json"),
    JSON.stringify(decisionLog, null, 2) + "\n",
    "utf8"
  );

  console.log("SNAPSHOT_OK", {
    keyMode,
    coingeckoBaseUrl: CG_BASE,
    serverUtcIso,
    localClockUtc,
    httpCount: httpLog.length,
    jupQuotesCount: jupiterQuotes.length,
    validJupQuotes: jupiterQuotes.filter((q) => q.routeValid).length,
  });
}

main().catch((err) => {
  console.error("SNAPSHOT_ERR:", err.message);
  process.exit(1);
});
