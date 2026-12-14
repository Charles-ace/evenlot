import { NextRequest, NextResponse } from "next/server";
import { getActiveSnapshot, SnapshotResponse } from "@/lib/coingecko";

let lastRefreshAt = 0;
let cachedRefreshResponse: SnapshotResponse | null = null;
let inflightRefresh: Promise<SnapshotResponse> | null = null;

export async function GET(req: NextRequest) {
  const wantsRefresh = req.nextUrl.searchParams.get("refresh") === "1";

  if (!wantsRefresh) {
    const res = await getActiveSnapshot({ refresh: false });
    return NextResponse.json(res);
  }

  const now = Date.now();
  if (cachedRefreshResponse && now - lastRefreshAt < 60_000) {
    return NextResponse.json({
      ...cachedRefreshResponse,
      cooldownActive: true,
    });
  }

  if (!inflightRefresh) {
    inflightRefresh = getActiveSnapshot({ refresh: true })
      .then((res) => {
        lastRefreshAt = Date.now();
        cachedRefreshResponse = res;
        return res;
      })
      .finally(() => {
        inflightRefresh = null;
      });
  }

  const res = await inflightRefresh;
  return NextResponse.json(res);
}
