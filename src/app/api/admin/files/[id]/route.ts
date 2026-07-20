import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params;
  const upload = await prisma.upload.findUnique({ where: { id } });
  if (!upload) return NextResponse.json({ error: "文件不存在" }, { status: 404 });
  const filePath = path.join(process.cwd(), "uploads", upload.candidateId, path.basename(upload.storedName));
  const data = await readFile(filePath).catch(() => null);
  if (!data) return NextResponse.json({ error: "文件已丢失" }, { status: 404 });
  const encoded = encodeURIComponent(upload.originalName).replace(/['()]/g, escape);
  return new NextResponse(data, { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encoded}`, "X-Content-Type-Options": "nosniff" } });
}
