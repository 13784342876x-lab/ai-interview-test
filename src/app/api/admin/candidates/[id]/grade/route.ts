import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recalculateCandidate } from "@/lib/exam-service";
import { GRADE_MAX } from "@/lib/constants";
import { safeText } from "@/lib/validation";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const gradeModule = body?.module as keyof typeof GRADE_MAX;
  const score = Number(body?.score);
  if (!(gradeModule in GRADE_MAX) || !Number.isFinite(score) || score < 0 || score > GRADE_MAX[gradeModule]) return NextResponse.json({ error: "评分模块或分数无效" }, { status: 400 });
  const candidate = await prisma.candidate.findUnique({ where: { id } });
  if (!candidate?.submittedAt) return NextResponse.json({ error: "只能为已提交答卷评分" }, { status: 409 });
  const riskTags = Array.isArray(body.riskTags) ? body.riskTags.slice(0, 20).map((x: unknown) => safeText(x, 50)) : [];
  await prisma.grade.upsert({
    where: { candidateId_module: { candidateId: id, module: gradeModule } },
    update: { score, comment: safeText(body.comment, 3000), riskTags: JSON.stringify(riskTags), reviewNotes: safeText(body.reviewNotes, 5000) },
    create: { candidateId: id, module: gradeModule, score, comment: safeText(body.comment, 3000), riskTags: JSON.stringify(riskTags), reviewNotes: safeText(body.reviewNotes, 5000) },
  });
  const updated = await recalculateCandidate(id);
  return NextResponse.json({ candidate: updated });
}
