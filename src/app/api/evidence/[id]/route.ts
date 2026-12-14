import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^[a-f0-9]{64}$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid evidence ID format (expected 64-char lowercase hex)." },
      { status: 400 }
    );
  }

  const filePath = path.join(process.cwd(), "data", "evidence", `${id}.json`);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Evidence not found." }, { status: 404 });
  }

  const content = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return NextResponse.json(content);
}
