import { NextResponse } from "next/server";
import { candidateSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateUpload, safeUploadBase } from "@/lib/upload";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { finalizeExpiredExams } from "@/lib/exam-service";

export async function POST(request: Request) {
  const candidateId = await candidateSession();
  if (!candidateId) return NextResponse.json({ error: "考试会话已失效" }, { status: 401 });
  const now = new Date();
  await finalizeExpiredExams(now);
  const candidate = await prisma.candidate.findUnique({ where: { id: candidateId } });
  if (!candidate || candidate.submittedAt || candidate.invalidatedAt || candidate.status === "ABANDONED" || candidate.expiresAt <= now) return NextResponse.json({ error: "当前答卷不可上传文件" }, { status: 409 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "请选择文件" }, { status: 400 });
  const validation = validateUpload(file.name, file.type, file.size);
  if (!validation.valid) return NextResponse.json({ error: validation.error }, { status: 400 });
  const ext = validation.ext!;

  const safeBase = safeUploadBase(file.name, ext);
  const storedName = `${randomUUID()}${ext}`;
  const relativeDir = path.join("uploads", candidateId);
  const absoluteDir = path.join(process.cwd(), relativeDir);
  await mkdir(absoluteDir, { recursive: true });
  await writeFile(path.join(absoluteDir, storedName), Buffer.from(await file.arrayBuffer()), { flag: "wx" });
  const [upload] = await prisma.$transaction([
    prisma.upload.create({ data: { candidateId, originalName: `${safeBase}${ext}`, storedName, mimeType: file.type, size: file.size } }),
    prisma.candidate.update({ where: { id: candidateId }, data: { lastActiveAt: now } }),
  ]);
  return NextResponse.json({ upload }, { status: 201 });
}
