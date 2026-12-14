# Real vs. Mocked Components (`EVENLOT`)

| Component | Status | Exact Details |
| --- | --- | --- |
| CoinGecko spot prices, 2026 daily series, & paired Solana DEX pools | **REAL** | Fetched live from CoinGecko API (`/ping`, `/coins/{id}`, `/market_chart/range`, `/onchain/networks/solana/tokens/multi`) with HTTP `Date` clock anchoring. |
| Jupiter Swap v2 round-trip quotes | **REAL** | Read-only `GET https://api.jup.ag/swap/v2/order` forward + reverse quotes across `$500`–`$20,000` buckets inspecting `errorCode` and `routePlan`. |
| Deterministic tax-loss & wash-cooldown engine | **REAL** | Pure TypeScript (`src/lib/engine.ts`) with 10 Vitest unit tests, RFC-4180 CSV exporter, and canonical SHA-256 digesting. |
| Solana `SPL ApproveChecked` + delegated `TransferChecked` + `SPL Memo` | **REAL (DEVNET)** | Executed on live Solana Devnet (`api.devnet.solana.com`), verifiable via Solana Explorer (`?cluster=devnet`) and `GET /api/verify?tx=`. |
| Negative `approved + 1` allowance-cap revert proof | **REAL (DEVNET)** | Live Devnet `ApproveChecked` setup + RPC `simulateTransaction` proving SPL Token `custom program error: 0x1` when exceeding cap. |
| Rehearsal SPL tokens (`dev-JitoSOL`, `dev-mSOL`, `dev-bSOL`) | **MOCKED** | Brand-new 9-decimal test SPL mints created on Solana Devnet (`src/lib/devnet-config.ts`) so judges and users test with `$0` mainnet risk. |
| Autonomous 6h sweep & `/api/mcp` interface | **REAL** | GitHub Actions `cron: "0 */6 * * *"` (`scripts/scheduled_sweep.mjs`) + live JSON-RPC 2.0 `/api/mcp` endpoint. |
| Mainnet wallet custody / live Mainnet swaps | **OUT OF SCOPE** | Zero Mainnet write transactions; designed for `$0` verifiable Devnet rehearsal. |
| Legal / CPA tax filing advice | **OUT OF SCOPE** | Form 8949-style CSV and tax-saving estimates are informational only — not tax advice. |
