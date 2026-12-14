import Link from "next/link";
import { ArrowRight, ExternalLink, Lock, CheckCircle2 } from "lucide-react";
import {
  readCommittedJson,
  type DecisionLogEntry,
  type SecurityProof,
} from "@/lib/data-loader";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default function ProofsPage() {
  const proof = readCommittedJson<SecurityProof>("data/security-proof.json");
  const logs = readCommittedJson<DecisionLogEntry[]>("data/decision-log.json");
  const committedRun = [...logs]
    .reverse()
    .find((entry) => entry.evidenceId && entry.harvestSignature);

  return (
    <div className="min-h-screen bg-[#fefefc] text-[#0c1424]">
      <SiteHeader darkHero />

      <section className="bg-[#090b11] py-16 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-[#c7175f]" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
              Cryptographic &amp; Devnet Proofs
            </span>
          </div>
          <h1 className="mt-3 max-w-3xl text-[36px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[48px]">
            Verifiable Devnet execution and on-chain allowance enforcement.
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-[#8c9bb5]">
            Inspect the negative SPL Token 0x1 revert proof, committed Devnet
            SPL Memo hashes, and what is live versus rehearsal-mocked.
          </p>
        </div>
      </section>

      <main className="arch-grid mx-auto max-w-[1200px] space-y-12 px-5 py-16 sm:px-8">
        <section className="rounded-[5px] border border-[#e3e8ef] bg-white p-7">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                Negative Security Proof
              </span>
              <h2 className="mt-1 text-[24px] font-medium text-[#0c1424]">
                SPL ApproveChecked Over-Cap Revert (approved + 1 raw unit)
              </h2>
            </div>
            <Lock className="h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-4">
              <div className="text-[12px] text-[#6b7a92]">
                Funded Holder Balance
              </div>
              <div className="mt-1 tabular-nums font-mono text-[16px] font-semibold">
                {proof.fundedBalanceRaw}
              </div>
            </div>
            <div className="rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-4">
              <div className="text-[12px] text-[#6b7a92]">
                Approved Delegate Cap
              </div>
              <div className="mt-1 tabular-nums font-mono text-[16px] font-semibold">
                {proof.approvedCapRaw}
              </div>
            </div>
            <div className="rounded-[4px] border border-[#c7175f]/30 bg-[#c7175f]/8 p-4">
              <div className="text-[12px] text-[#c7175f]">
                Attempted Transfer (+1)
              </div>
              <div className="mt-1 tabular-nums font-mono text-[16px] font-semibold text-[#c7175f]">
                {proof.attemptedAmountRaw}
              </div>
            </div>
          </div>

          <pre className="mt-5 overflow-x-auto rounded-[4px] bg-[#090b11] p-4 font-mono text-[11px] text-[#33e9da]">
            {proof.logs.join("\n")}
          </pre>

          <div className="mt-4">
            <a
              href={proof.setupExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#c7175f] hover:underline"
            >
              View Setup ApproveChecked Transaction on Devnet Explorer
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>

        {committedRun && (
          <section
            id="rehearsal"
            className="rounded-[5px] border border-[#e3e8ef] bg-white p-7"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  Committed Devnet Rehearsal
                </span>
                <h2 className="mt-1 text-[24px] font-medium text-[#0c1424]">
                  Canonical SHA-256 + SPL Memo Verification
                </h2>
              </div>
              <CheckCircle2 className="h-5 w-5 text-[#15803d]" />
            </div>

            <div className="mt-4 space-y-2 font-mono text-[12px] text-[#4f5d75]">
              <div>Timestamp (on-chain): {committedRun.timestampUtc}</div>
              <div className="break-all">SHA-256: {committedRun.evidenceId}</div>
              <div className="flex flex-wrap gap-4 pt-2">
                {committedRun.approveSignature && (
                  <a
                    href={`https://explorer.solana.com/tx/${committedRun.approveSignature}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#c7175f] hover:underline"
                  >
                    Tx A (ApproveChecked) <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {committedRun.harvestSignature && (
                  <a
                    href={`https://explorer.solana.com/tx/${committedRun.harvestSignature}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#c7175f] hover:underline"
                  >
                    Tx B (TransferChecked + Memo){" "}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </section>
        )}

        <section
          id="honesty"
          className="overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white"
        >
          <div className="border-b border-[#e3e8ef] px-7 py-5">
            <h2 className="text-[20px] font-semibold text-[#0c1424]">
              Real vs. Mocked Scope Disclosure
            </h2>
          </div>
          <div className="divide-y divide-[#e3e8ef] text-[13px]">
            {[
              [
                "REAL",
                "CoinGecko Pro spot prices, 365-day USD history, and paired DEX pool liquidity",
              ],
              [
                "REAL",
                "Jupiter Swap v2 read-only round-trip quotes across $500–$20,000 buckets",
              ],
              [
                "REAL",
                "Solana Devnet SPL ApproveChecked, delegated TransferChecked, SPL Memo SHA-256, and 0x1 revert proof",
              ],
              [
                "MOCKED",
                "Devnet test SPL mints (dev-JitoSOL, dev-mSOL, dev-bSOL) and ephemeral rehearsal wallets",
              ],
              [
                "OUT OF SCOPE",
                "Mainnet fund swaps, tax filing submission, or legal/tax advice",
              ],
            ].map(([status, desc]) => (
              <div key={desc} className="flex items-center gap-4 px-7 py-4">
                <span
                  className={`w-28 shrink-0 font-mono text-[11px] font-semibold ${
                    status === "REAL"
                      ? "text-[#15803d]"
                      : status === "MOCKED"
                      ? "text-[#c7175f]"
                      : "text-[#6b7a92]"
                  }`}
                >
                  {status}
                </span>
                <span className="text-[#4f5d75]">{desc}</span>
              </div>
            ))}
          </div>
        </section>

        <div>
          <Link
            href="/app"
            className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#ad1252]"
          >
            Verify Hash Live in Console
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
