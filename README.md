# EVENLOT — LST-Only Automated Tax-Loss Harvesting Agent on Solana

> Harvest Solana staking losses before Dec 31 — stay 100% invested in staked SOL (`SOL`, `JitoSOL`, `mSOL`, `bSOL`).

- **Track:** CoinGecko API × Superteam "Long Tail" — AI Agents track
- **First Commit Date:** `14 Dec 2026` (built greenfield during the hackathon)
- **Live App:** https://evenlot.vercel.app
- **GitHub Repo:** https://github.com/Charles-ace/evenlot
- **Demo Video (<= 3 min):** `[DEMO_VIDEO_URL]`

---

## Quickstart

```bash
git clone https://github.com/Charles-ace/evenlot.git
cd solana-lst-tax-harvester
npm install
cp .env.example .env.local
```

Populate `.env.local` using either a free CoinGecko **Demo** key or an **Analyst/Pro** key:

| Variable | Demo Tier (`$0`) | Pro / Analyst Tier | Notes |
| --- | --- | --- | --- |
| `COINGECKO_BASE_URL` | `https://api.coingecko.com/api/v3` | `https://pro-api.coingecko.com/api/v3` | Must pair with header below |
| `COINGECKO_KEY_HEADER` | `x-cg-demo-api-key` | `x-cg-pro-api-key` | Required for live snapshot refresh |
| `COINGECKO_API_KEY` | Your Demo key | Your Pro/Analyst key | Never commit real keys |
| `SOLANA_DEVNET_RPC_URL` | `https://api.devnet.solana.com` | `https://api.devnet.solana.com` | Public Devnet RPC |
| `SPONSOR_WALLET_SECRET` | Base58 or JSON keypair | Base58 or JSON keypair | Needed only for Devnet tx execution |
| `JUPITER_API_KEY` | Optional | Optional | Attached only if non-empty |
| `SNAPSHOT_ONLY` | `false` (`true` for offline mode) | `false` | Forces committed snapshot fallback |

Run verification and start locally:

```bash
npx tsc --noEmit
npx vitest run --reporter=verbose
npm run build
npm run start -- -p 3201
```

Open `http://127.0.0.1:3201` (Overview) or `http://127.0.0.1:3201/app` (Agent Console).

---

## How Coingecko API is used

EVENLOT grounds every lot valuation, historical cost basis, and twin pool safety check in four CoinGecko endpoints:

1. **`GET /ping`:** Anchors canonical `serverUtcIso` from CoinGecko's HTTP `Date` response header (avoiding local clock skew).
2. **`GET /coins/{id}`:** Fetches live USD spot prices, 24h/30d/1y changes, and canonical `platforms.solana` mint addresses for `solana`, `jito-staked-sol`, `msol`, and `blazestake-staked-sol`.
3. **`GET /coins/{id}/market_chart/range`:** Resolves 2026 daily USD cost-basis history (enforcing the 365-day window cap via `UNSUPPORTED_PRE_365D`).
4. **`GET /onchain/networks/solana/tokens/multi/{mints}?include=top_pools&include_composition=true`:** Parses two-sided paired DEX liquidity (`base_token_liquidity_usd + quote_token_liquidity_usd`) across Orca and Raydium pools, flagging omitted mints (`SKIP_THIN_POOL`).

When `SNAPSHOT_ONLY=true` or no API key is configured, EVENLOT falls back cleanly to the committed `data/snapshots/latest.json` with an explicit `"Showing a snapshot from <serverDate>. Live data unavailable."` banner.

Data by [Coingecko API](https://www.coingecko.com/en/api).

---

## How Solana is used

1. **Scoped `SPL ApproveChecked` Delegation (`Tx A`):** An ephemeral holder wallet receives test `dev-LST` tokens and grants an exact `ApproveChecked` allowance (`harvestRawAmount` only) to the EVENLOT agent delegate keypair—never surrendering custody of the underlying wallet.
2. **Autonomous Delegated Harvest + `SPL Memo` (`Tx B`):** Signed by `[sponsor, agentDelegate]` (without the owner keypair), the agent transfers the approved `harvestRawAmount`, delivers the twin `dev-LST` (`twinOutRawAmount`), and writes an immutable 64-char SHA-256 hex digest of the canonical JSON evidence receipt via `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`.
3. **Negative Allowance-Cap Revert Proof (`scripts/test_delegate_cap.mjs`):** Funds a test ATA with `approvedCap + 1` raw units, approves `approvedCap`, and simulates an attempted `approvedCap + 1` transfer by the agent delegate—proving on-chain SPL Token `custom program error: 0x1` (`insufficient funds`) enforcement.

---

## Autonomous Agent Loop & MCP Interface

- **6-Hour Autonomous Sweep (`.github/workflows/scheduled-sweep.yml` & `scripts/scheduled_sweep.mjs`):** Runs every 6 hours (`cron: "0 */6 * * *"`), refreshes CoinGecko + Jupiter Swap v2 quotes, evaluates default 2026 lots deterministically, optionally executes a Devnet delegated harvest rehearsal (`EXECUTE_DEVNET_SWEEP=true`), and appends bounded entries to `data/decision-log.json`.
- **MCP JSON-RPC 2.0 Endpoint (`/api/mcp`):** Exposes `evaluate_lst_harvest` and `get_harvest_log` via `tools/list` and `tools/call` for external AI agent integration.

---

## Honesty & Scope

See [REAL_VS_MOCKED.md](./REAL_VS_MOCKED.md) for a strict breakdown of live vs. rehearsal components. All tax-loss calculations, Jupiter round-trip quotes, and Form 8949-style CSV exports are **informational only — not tax advice**. On-chain settlement executes on **Solana Devnet** using test SPL mints (`dev-JitoSOL`, `dev-mSOL`, `dev-bSOL`).

---

## Screenshots

- [Landing Overview](docs/screenshots/01-landing.png)
- [Agent Console & Lot Triage](docs/screenshots/02-console-triage.png)
- [Browser Hash Verification, Security Proof & MCP](docs/screenshots/03-verify-security-mcp.png)
