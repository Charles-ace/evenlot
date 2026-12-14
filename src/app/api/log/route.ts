import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

export async function GET() {
  const p = path.resolve(process.cwd(), "data/decision-log.json");
  if (!fs.existsSync(p)) {
    return NextResponse.json([]);
  }
  const entries = JSON.parse(fs.readFileSync(p, "utf8"));
  return NextResponse.json(entries);
}
