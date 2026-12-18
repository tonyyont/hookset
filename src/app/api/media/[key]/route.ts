import { NextResponse } from "next/server";
import { ensureSchema, getSql } from "@/lib/db";

function toBuffer(raw: unknown): Buffer {
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw);
  if (typeof raw === "string") {
    if (raw.startsWith("\\x")) {
      return Buffer.from(raw.slice(2), "hex");
    }
    return Buffer.from(raw, "base64");
  }
  throw new Error("Unsupported media payload type");
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ key: string }> },
) {
  const { key } = await context.params;
  if (!key || !/^[a-zA-Z0-9._-]+$/.test(key)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT content_type, data FROM card_media WHERE media_key = ${key} LIMIT 1
  `;
  if (!rows.length) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const buf = toBuffer(rows[0].data);
  const contentType = String(rows[0].content_type || "image/jpeg");
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(buf.length),
    },
  });
}
