import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { csvDocument } from "@/lib/csv";
import { gradingProgress, gradingStatusLabel } from "@/lib/grading";
import { objectiveMaxForVersion } from "@/lib/exam-version";

export async function GET(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const search = (params.get("search") || "").slice(0, 100);
  const position = (params.get("position") || "").slice(0, 80);
  const statusFilter = params.get("status") || "";
  const recordView = params.get("recordView") === "unsubmitted" ? "unsubmitted" : "submitted";
  const minScoreRaw = params.get("minScore");
  const maxScoreRaw = params.get("maxScore");
  const minScore = minScoreRaw === null || minScoreRaw === "" ? null : Number(minScoreRaw);
  const maxScore = maxScoreRaw === null || maxScoreRaw === "" ? null : Number(maxScoreRaw);
  const order = params.get("order") === "asc" ? "asc" : "desc";

  const candidates = await prisma.candidate.findMany({
    where: {
      ...(search ? { OR: [{ name: { contains: search } }, { identifier: { contains: search } }] } : {}),
      ...(position ? { position } : {}),
      submittedAt: recordView === "submitted" ? { not: null } : null,
    },
    orderBy: { submittedAt: order },
    include: { grades: true },
  });

  let rows = candidates.map((candidate) => {
    const progress = gradingProgress(candidate.grades, candidate.examVersion);
    return {
      ...candidate,
      gradingProgress: progress,
      gradingStatus: recordView === "unsubmitted" ? "UNSUBMITTED" : progress.status,
      gradingStatusLabel: recordView === "unsubmitted" ? "未提交" : gradingStatusLabel(progress.status),
      finalScore: progress.status === "GRADED" ? candidate.totalScore : null,
      finalAbilityLevel: progress.status === "GRADED" ? candidate.abilityLevel : null,
      objectiveMaxScore: objectiveMaxForVersion(candidate.examVersion),
    };
  });

  if (recordView === "submitted") {
    if (statusFilter === "NEEDS_REVIEW") rows = rows.filter((row) => row.gradingStatus !== "GRADED");
    else if (["PENDING", "GRADING", "GRADED"].includes(statusFilter)) rows = rows.filter((row) => row.gradingStatus === statusFilter);
    if (minScore !== null || maxScore !== null) rows = rows.filter((row) => row.finalScore !== null
      && (minScore === null || (Number.isFinite(minScore) && row.finalScore >= minScore))
      && (maxScore === null || (Number.isFinite(maxScore) && row.finalScore <= maxScore)));
  }

  const unsubmittedCount = await prisma.candidate.count({ where: { submittedAt: null } });
  const positions = await prisma.candidate.findMany({ distinct: ["position"], select: { position: true } });

  if (params.get("format") === "csv") {
    const header = ["姓名", "应聘岗位", "候选人编号", "提交时间", "客观题得分", "人工评分进度", "评分状态", "最终总分", "能力等级"];
    const content = csvDocument([header, ...rows.map((candidate) => [
      candidate.name,
      candidate.position,
      candidate.identifier,
      candidate.submittedAt?.toLocaleString("zh-CN") || "未提交",
      candidate.objectiveScore,
      `${candidate.gradingProgress.completed}/${candidate.gradingProgress.total}`,
      candidate.gradingStatusLabel,
      candidate.finalScore ?? "待人工评分",
      candidate.finalAbilityLevel ?? "待人工评分",
    ])]);
    return new NextResponse(content, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=candidates.csv" } });
  }

  return NextResponse.json({ candidates: rows, positions: positions.map((item) => item.position), unsubmittedCount, recordView });
}
