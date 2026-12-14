# EVENLOT Demo Script (<= 2m 50s)

- **0:00 — Hook (17 days before Dec 31):**
  "It is mid-December—17 days before the tax year closes. Solana LST holders sitting on 2026 drawdowns miss tax-loss harvests because tracking basis, pool depth, and 30-day wash windows across wallets is painful. EVENLOT automates this end-to-end on Solana while keeping you 100% invested in staked SOL."
- **0:25 — Live CoinGecko 2026 Drawdown, Paired Pools & Jupiter v2:**
  Show `/` landing metrics: live CoinGecko 2026 `JitoSOL` drawdown from peak (`-58.45%`), two-sided paired DEX liquidity on Orca/Raydium, and live Jupiter Swap v2 round-trip bps across discrete buckets (`$500`–`$20,000`).
- **0:55 — Interactive Policy Flip & Cooldown Guard (`/app`):**
  Open `/app`. Point out `lot-bsol-cooldown` (`SKIP_COOLDOWN`) and `bSOL` skipped on `lot-jito-peak`. Slide **Min Benefit / Cost Multiple** from `1.5x` down to `1.0x` (or Tax Rate up to `35%`)—watch `lot-msol-shallow` flip live from `SKIP_COST` to `HARVEST`.
- **1:30 — 1-Click Devnet Delegated Harvest & Browser Hash Verify:**
  Click **Run Delegated Harvest (Devnet)** on `lot-jito-peak`. Show Tx A (`ApproveChecked` exact cap) and Tx B (delegated `TransferChecked + SPL Memo` signed by `[sponsor, agent]` without owner key). Click **Verify Hash in Browser** -> `match=true` (`browser === memo`).
- **2:00 — Negative Security Proof & Form 8949 CSV:**
  Highlight the **On-Chain Allowance-Cap Security Proof** (`25.000000001` funded, `25.000000000` approved, `25.000000001` attempted -> `SPL Token 0x1` revert). Click **Download Form 8949-Ready CSV**.
- **2:25 — Autonomous Decision Log, MCP Tool & Close:**
  Show the chronological Decision Log + click **Test `evaluate_lst_harvest` via MCP** (`/api/mcp`). Close with: "Grounded in CoinGecko API, routed via Jupiter Swap v2, and enforced by Solana SPL delegation. Informational only—not tax advice."
