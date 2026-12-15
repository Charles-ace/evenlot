# Build-in-Public X Posts

## Post 1 — Launch & Mechanism
Built **EVENLOT** for the @coingecko_api × @superteam Long Tail Hackathon (AI Agents track): an autonomous Solana LST (`JitoSOL`, `mSOL`, `bSOL`) tax-loss harvesting agent.

- 2026 USD cost basis + two-sided DEX pool depth via CoinGecko API
- Exact round-trip slippage gates via Jupiter Swap v2
- Scoped `SPL ApproveChecked` delegation + `SPL Memo` SHA-256 receipts on Devnet

Live app: https://evenlot.vercel.app
Demo: https://youtu.be/Drz1i_NHs8c

## Post 2 — Security & MCP Proof
Most AI finance demos ask for full wallet custody. **EVENLOT** enforces exact-amount `SPL ApproveChecked` caps on Solana:

We proved on Devnet that even when an ATA holds `cap + 1` raw tokens, an agent attempting `cap + 1` fails with SPL Token `0x1` (`insufficient funds`). Plus live `/api/mcp` JSON-RPC tools & browser SHA-256 memo verification.

Built with @coingecko_api & @superteam: https://evenlot.vercel.app
