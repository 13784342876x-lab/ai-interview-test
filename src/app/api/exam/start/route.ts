import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { startExamSchema } from "@/lib/validation";
import { EXAM_DURATION_MINUTES } from "@/lib/constants";
import { setCandidateSession } from "@/lib/auth";
import { CURRENT_EXAM_VERSION } from "@/lib/exam-version";

export async function POST(request: Request) {
  const parsed = startExamSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "请完整、正确地填写考试信息" }, { status: 400 });
  const data = parsed.data;
  if (data.examCode !== (process.env.EXAM_CODE || "AI2026")) return NextResponse.json({ error: "考试码无效" }, { status: 400 });

  const existing = await prisma.candidate.findUnique({ where: { examCode_identifier: { examCode: data.examCode, identifier: data.identifier } } });
  if (existing) {
    if (existing.submittedAt) return NextResponse.json({ error: "该候选人已提交，不能重复参加考试" }, { status: 409 });
    await setCandidateSession(existing.id);
    return NextResponse.json({ id: existing.id, resumed: true });
  }

  const startedAt = new Date();
  const candidate = await prisma.candidate.create({
    data: {
      name: data.name,
      position: data.position,
      identifier: data.identifier,
      aiTools: JSON.stringify(data.aiTools),
      aiExperience: data.aiExperience,
      usedCodingAI: data.usedCodingAI,
      declaration: true,
      examCode: data.examCode,
      examVersion: CURRENT_EXAM_VERSION,
      startedAt,
      expiresAt: new Date(startedAt.getTime() + EXAM_DURATION_MINUTES * 60_000),
    },
  });
  await setCandidateSession(candidate.id);
  return NextResponse.json({ id: candidate.id, resumed: false }, { status: 201 });
}
