import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recalculateCandidate } from "@/lib/exam-service";
import { gradingProgress, ManualModuleId, moduleDefinition, validateBreakdown } from "@/lib/grading";
import { CURRENT_EXAM_VERSION, normalizeExamVersion, questionIdsForVersion } from "@/lib/exam-version";

const MANUAL_MODULES = new Set<ManualModuleId>(["OFFICE", "VERIFICATION", "SAFETY", "CODING"]);

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const candidate = await prisma.candidate.findUnique({ where: { id } });
  if (!candidate?.submittedAt) return NextResponse.json({ error: "只能为已提交答卷评分" }, { status: 409 });

  let questionId: string | null = typeof body?.questionId === "string" ? body.questionId : null;
  let gradeModule = typeof body?.module === "string" && MANUAL_MODULES.has(body.module as ManualModuleId)
    ? body.module as ManualModuleId
    : null;

  if (questionId) {
    if (!questionIdsForVersion(candidate.examVersion).includes(questionId)) {
      return NextResponse.json({ error: "题目不属于当前试卷" }, { status: 400 });
    }
    const question = await prisma.question.findUnique({ where: { id: questionId } });
    if (!question || question.correctAnswer !== null || !MANUAL_MODULES.has(question.section as ManualModuleId)) {
      return NextResponse.json({ error: "该题不属于人工评分题" }, { status: 400 });
    }
    gradeModule = question.section as ManualModuleId;
  } else if (gradeModule) {
    const question = await prisma.question.findFirst({
      where: {
        id: { in: [...questionIdsForVersion(candidate.examVersion)] },
        section: gradeModule,
        correctAnswer: null,
      },
      orderBy: { order: "asc" },
    });
    questionId = question?.id ?? null;
  }

  if (!gradeModule || !questionId) return NextResponse.json({ error: "评分题目无效" }, { status: 400 });
  const definition = moduleDefinition(gradeModule, candidate.examVersion);
  if (!definition) return NextResponse.json({ error: "评分规则不存在" }, { status: 400 });

  let score: number;
  let breakdown: Record<string, number>;
  if (body?.breakdown === undefined) {
    if (normalizeExamVersion(candidate.examVersion) === CURRENT_EXAM_VERSION) {
      return NextResponse.json({ error: "新版答卷必须填写分项得分" }, { status: 400 });
    }
    score = Number(body?.score);
    if (!Number.isFinite(score) || score < 0 || score > definition.maxScore) {
      return NextResponse.json({ error: `题目总分必须在 0—${definition.maxScore} 分之间` }, { status: 400 });
    }
    breakdown = {};
  } else {
    const validation = validateBreakdown(gradeModule, body.breakdown, candidate.examVersion);
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });
    score = validation.score;
    breakdown = validation.breakdown;
  }

  // 只更新分数与分项；历史 comment、riskTags、reviewNotes 字段保持原值。
  await prisma.grade.upsert({
    where: { candidateId_module: { candidateId: id, module: gradeModule } },
    update: { score, breakdown: JSON.stringify(breakdown) },
    create: { candidateId: id, module: gradeModule, score, breakdown: JSON.stringify(breakdown) },
  });
  const updated = await recalculateCandidate(id);
  const grades = await prisma.grade.findMany({ where: { candidateId: id } });
  const progress = gradingProgress(grades, candidate.examVersion);
  return NextResponse.json({
    saved: true,
    questionId,
    module: gradeModule,
    score,
    progress,
    finalScore: progress.status === "GRADED" ? updated.totalScore : null,
    abilityLevel: progress.status === "GRADED" ? updated.abilityLevel : null,
  });
}
