import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/coingecko";
import { APP_NAME } from "@/lib/config";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry, LotInput } from "@/lib/types";

const TOOLS = [
  {
    name: "evaluate_lst_harvest",
    description:
      "Evaluate Solana LST tax-loss harvesting lots deterministically against live/snapshot CoinGecko prices, paired pool depth, and Jupiter Swap v2 quotes.",
    inputSchema: {
      type: "object",
      properties: {
        lots: { type: "array", description: "Optional custom LST lots" },
        marginalTaxRatePct: { type: "number", default: 25 },
        minBenefitToCostRatio: { type: "number", default: 1.5 },
        washCooldownDays: { type: "number", default: 30 },
        minPoolDepthMultiple: { type: "number", default: 5 },
      },
    },
  },
  {
    name: "get_harvest_log",
    description: "Read the committed EVENLOT autonomous harvest & snapshot decision log.",
    inputSchema: { type: "object", properties: {} },
  },
];

export async function GET() {
  return NextResponse.json({
    protocol: "mcp",
    version: "2024-11-05",
    serverInfo: { name: APP_NAME, version: "0.1.0" },
    tools: TOOLS,
  });
}

export async function POST(req: NextRequest) {
  let rpc: {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: { name?: string; arguments?: unknown };
  };
  try {
    rpc = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: malformed JSON." },
      },
      { status: 400 }
    );
  }

  const id = rpc.id ?? null;

  if (rpc.method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: APP_NAME, version: "0.1.0" },
      },
    });
  }

  if (rpc.method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: { tools: TOOLS },
    });
  }

  if (rpc.method === "tools/call") {
    const toolName = rpc.params?.name;
    const rawArgs = rpc.params?.arguments;

    if (toolName === "evaluate_lst_harvest") {
      if (
        rawArgs !== undefined &&
        (rawArgs === null || typeof rawArgs !== "object" || Array.isArray(rawArgs))
      ) {
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32602,
              message: "Invalid params: arguments must be an object.",
            },
          },
          { status: 400 }
        );
      }
      const argsObj = (rawArgs ?? {}) as Record<string, unknown>;
      if (argsObj.lots !== undefined && !Array.isArray(argsObj.lots)) {
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32602,
              message: "Invalid params: lots must be an array.",
            },
          },
          { status: 400 }
        );
      }

      try {
        const { snapshot } = await getActiveSnapshot({ refresh: false });
        const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
        const cooldowns = fs.existsSync(cdPath)
          ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
          : [];
        const lots =
          Array.isArray(argsObj.lots) && argsObj.lots.length > 0
            ? (argsObj.lots as LotInput[])
            : buildDefaultPresetLots(snapshot);
        const summary = evaluateHarvestPlan({
          lots,
          marginalTaxRatePct:
            typeof argsObj.marginalTaxRatePct === "number"
              ? argsObj.marginalTaxRatePct
              : undefined,
          minBenefitToCostRatio:
            typeof argsObj.minBenefitToCostRatio === "number"
              ? argsObj.minBenefitToCostRatio
              : undefined,
          washCooldownDays:
            typeof argsObj.washCooldownDays === "number"
              ? argsObj.washCooldownDays
              : undefined,
          minPoolDepthMultiple:
            typeof argsObj.minPoolDepthMultiple === "number"
              ? argsObj.minPoolDepthMultiple
              : undefined,
          activeCooldowns: cooldowns,
          snapshot,
        });
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(summary) }],
          },
        });
      } catch (err) {
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32602,
              message:
                err instanceof Error ? err.message : "Invalid tool arguments.",
            },
          },
          { status: 400 }
        );
      }
    }

    if (toolName === "get_harvest_log") {
      const p = path.resolve(process.cwd(), "data/decision-log.json");
      const entries = fs.existsSync(p)
        ? JSON.parse(fs.readFileSync(p, "utf8"))
        : [];
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(entries) }],
        },
      });
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unknown tool: ${String(toolName)}` },
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${String(rpc.method)}` },
    },
    { status: 400 }
  );
}
