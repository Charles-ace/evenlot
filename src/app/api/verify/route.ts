import bs58 from "bs58";
import { NextRequest, NextResponse } from "next/server";
import { verifyDevnetTransaction } from "@/lib/devnet";

export async function GET(req: NextRequest) {
  const sig = (req.nextUrl.searchParams.get("tx") || "").trim();
  if (!sig) {
    return NextResponse.json({ error: "Missing tx query parameter." }, { status: 400 });
  }

  try {
    const decoded = bs58.decode(sig);
    if (decoded.length !== 64) {
      return NextResponse.json(
        { error: "Invalid Solana signature length (expected 64 bytes)." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid base58 signature." },
      { status: 400 }
    );
  }

  try {
    const verified = await verifyDevnetTransaction(sig);
    return NextResponse.json(verified);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 404 }
    );
  }
}
