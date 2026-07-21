import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { csvDocument } from "@/lib/csv";
import { gradingProgress, gradingStatusLabel } from "@/lib/grading";
import { objectiveMaxForVersion } from "@/lib/exam-version";
import { finalizeExpiredExams } from "@/lib/exam-service";

export async function GET(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  await finalizeExpiredExams();
  const params = request.nextUrl.searchParams;
  const search = (params.get("search") || "").slice(0, 100);
  const position = (params.get("position") || "").slice(0, 80);
  const statusFilter = params.get("status") || "";
  const minScoreRaw = params.get("minScore");
  const maxScoreRaw = params.get("maxScore");
  const minScore = minScoreRaw === null || minScoreRaw === "" ? null : Number(minScoreRaw);
  const maxScore = maxScoreRaw === null || maxScoreRaw === "" ? null : Number(maxScoreRaw);
  const order = params.get("order") === "asc" ? "asc" : "desc";

  const candidates = await prisma.candidate.findMany({
    where: {
      submittedAt: { not: null },
      ...(search ? { OR: [{ name: { contains: search } }, { identifier: { contains: search } }] } : {}),
      ...(position ? { position } : {}),
    },
    orderBy: { submittedAt: order },
    include: { grades: true },
  });

  let rows = candidates.map((candidate) => {
    const progress = gradingProgress(candidate.grades, candidate.examVersion);
    return {
      ...candidate,
      gradingProgress: progress,
      gradingStatus: progress.status,
      gradingStatusLabel: gradingStatusLabel(progress.status),
      finalScore: progress.status === "GRADED" ? candidate.totalScore : null,
      finalAbilityLevel: progress.status === "GRADED" ? candidate.abilityLevel : null,
      objectiveMaxScore: objectiveMaxForVersion(candidate.examVersion),
    };
  });

  if (statusFilter === "NEEDS_REVIEW") rows = rows.filter((row) => row.gradingStatus !== "GRADED");
  else if (["PENDING", "GRADING", "GRADED"].includes(statusFilter)) rows = rows.filter((row) => row.gradingStatus === statusFilter);
  if (minScore !== null || maxScore !== null) rows = rows.filter((row) => row.finalScore !== null
    && (minScore === null || (Number.isFinite(minScore) && row.finalScore >= minScore))
    && (maxScore === null || (Number.isFinite(maxScore) && row.finalScore <= maxScore)));

  const positions = await prisma.candidate.findMany({
    where: { submittedAt: { not: null } }, distinct: ["position"], select: { position: true },
  });

  if (params.get("format") === "csv") {
    const header = ["姓名", "应聘岗位", "手机号后四位", "考试版本", "开始时间", "提交时间", "提交方式", "用时", "客观题得分", "第21题得分（AI协助办公）", "第22题得分（结果核验）", "第23题得分（安全合规）", "第24题得分（AI应用）", "人工评分合计", "最终总分", "评分状态", "能力等级"];
    const content = csvDocument([header, ...rows.map((candidate) => [
      candidate.name,
      candidate.position,
      candidate.identifier,
      candidate.examVersion,
      candidate.startedAt.toLocaleString("zh-CN"),
      candidate.submittedAt!.toLocaleString("zh-CN"),
      candidate.submissionMode === "TIMEOUT" ? "超时自动提交" : candidate.submissionMode === "MANUAL" ? "手动提交" : "历史提交",
      formatDuration(candidate.startedAt, candidate.submittedAt!),
      `${candidate.objectiveScore} / ${candidate.objectiveMaxScore}`,
      gradeScore(candidate.grades, "OFFICE"),
      gradeScore(candidate.grades, "VERIFICATION"),
      gradeScore(candidate.grades, "SAFETY"),
      gradeScore(candidate.grades, "CODING"),
      candidate.grades.reduce((sum, grade) => sum + grade.score, 0),
      candidate.finalScore ?? "待人工评分",
      candidate.gradingStatusLabel,
      candidate.finalAbilityLevel ?? "待人工评分",
    ])]);
    return new NextResponse(content, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=candidates.csv" } });
  }

  return NextResponse.json({
    candidates: rows.map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      position: candidate.position,
      phoneLast4: candidate.identifier,
      startedAt: candidate.startedAt,
      submittedAt: candidate.submittedAt,
      submissionMode: candidate.submissionMode,
      objectiveScore: candidate.objectiveScore,
      gradingProgress: candidate.gradingProgress,
      gradingStatus: candidate.gradingStatus,
      finalScore: candidate.finalScore,
      finalAbilityLevel: candidate.finalAbilityLevel,
      objectiveMaxScore: candidate.objectiveMaxScore,
    })),
    positions: positions.map((item) => item.position),
  });
}

function gradeScore(grades: Array<{ module: string; score: number }>, module: string) {
  return grades.find((grade) => grade.module === module)?.score ?? "未评分";
}

function formatDuration(startedAt: Date, submittedAt: Date) {
  const totalSeconds = Math.max(0, Math.round((submittedAt.getTime() - startedAt.getTime()) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0 ? `${hours}小时${minutes}分${seconds}秒` : `${minutes}分${seconds}秒`;
}
