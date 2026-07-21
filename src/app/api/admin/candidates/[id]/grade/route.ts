import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recalculateCandidate } from "@/lib/exam-service";
import { safeText } from "@/lib/validation";
import { gradingProgress, ManualModuleId, moduleDefinition, validateBreakdown } from "@/lib/grading";
import { CURRENT_EXAM_VERSION, normalizeExamVersion } from "@/lib/exam-version";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const candidate = await prisma.candidate.findUnique({ where: { id } });
  if (!candidate?.submittedAt) return NextResponse.json({ error: "只能为已提交答卷评分" }, { status: 409 });
  const gradeModule = body?.module as ManualModuleId;
  const definition = moduleDefinition(gradeModule, candidate.examVersion);
  if (!definition) return NextResponse.json({ error: "评分模块无效" }, { status: 400 });
  const riskTags = Array.isArray(body.riskTags) ? body.riskTags.slice(0, 20).map((x: unknown) => safeText(x, 50)) : [];
  let score: number;
  let breakdown: Record<string, number>;
  if (body.breakdown === undefined) {
    if (normalizeExamVersion(candidate.examVersion) === CURRENT_EXAM_VERSION) {
      return NextResponse.json({ error: "新版答卷必须填写分项得分" }, { status: 400 });
    }
    score = Number(body.score);
    if (!Number.isFinite(score) || score < 0 || score > definition.maxScore) return NextResponse.json({ error: `模块总分必须在 0—${definition.maxScore} 分之间` }, { status: 400 });
    breakdown = {};
  } else {
    const validation = validateBreakdown(gradeModule, body.breakdown, candidate.examVersion);
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });
    score = validation.score;
    breakdown = validation.breakdown;
  }
  await prisma.grade.upsert({
    where: { candidateId_module: { candidateId: id, module: gradeModule } },
    update: { score, breakdown: JSON.stringify(breakdown), comment: safeText(body.comment, 3000), riskTags: JSON.stringify(riskTags), reviewNotes: safeText(body.reviewNotes, 5000) },
    create: { candidateId: id, module: gradeModule, score, breakdown: JSON.stringify(breakdown), comment: safeText(body.comment, 3000), riskTags: JSON.stringify(riskTags), reviewNotes: safeText(body.reviewNotes, 5000) },
  });
  const updated = await recalculateCandidate(id);
  const grades = await prisma.grade.findMany({ where: { candidateId: id } });
  return NextResponse.json({ candidate: updated, progress: gradingProgress(grades, candidate.examVersion) });
}
