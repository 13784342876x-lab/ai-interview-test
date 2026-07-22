import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStorageAdapter, uploadStorageKey } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
    const { id } = await params;
    const upload = await prisma.upload.findUnique({ where: { id } });
    if (!upload) return NextResponse.json({ error: "文件不存在" }, { status: 404 });
    const data = await getStorageAdapter().get(uploadStorageKey(upload.candidateId, upload.storedName));
    if (!data) return NextResponse.json({ error: "文件已丢失" }, { status: 404 });
    const encoded = encodeURIComponent(upload.originalName).replace(/['()]/g, escape);
    const body = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    return new NextResponse(body, { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encoded}`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "文件读取暂时不可用，请稍后重试" }, { status: 503 });
  }
}
