import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { csvDocument } from "@/lib/csv";

export async function GET(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const p = request.nextUrl.searchParams;
  const search = (p.get("search") || "").slice(0, 100);
  const position = (p.get("position") || "").slice(0, 80);
  const status = p.get("status") || "";
  const minScore = Number(p.get("minScore") || 0);
  const maxScore = Number(p.get("maxScore") || 100);
  const order = p.get("order") === "asc" ? "asc" : "desc";
  const candidates = await prisma.candidate.findMany({
    where: {
      ...(search ? { OR: [{ name: { contains: search } }, { identifier: { contains: search } }] } : {}),
      ...(position ? { position } : {}),
      ...(status === "SUBMITTED" ? { submittedAt: { not: null } } : status === "IN_PROGRESS" ? { submittedAt: null } : {}),
      totalScore: { gte: Number.isFinite(minScore) ? minScore : 0, lte: Number.isFinite(maxScore) ? maxScore : 100 },
    },
    orderBy: { startedAt: order }, include: { uploads: true },
  });
  const rows = candidates.map((c) => ({ ...c, durationMinutes: c.submittedAt ? Math.round((c.submittedAt.getTime() - c.startedAt.getTime()) / 60000) : null }));
  if (p.get("format") === "csv") {
    const header = ["姓名", "应聘岗位", "候选人编号", "开始时间", "提交时间", "用时(分钟)", "客观题得分", "主观题得分", "总分", "评分状态", "能力等级"];
    const content = csvDocument([header, ...rows.map((c) => [c.name, c.position, c.identifier, c.startedAt.toLocaleString("zh-CN"), c.submittedAt?.toLocaleString("zh-CN") || "未提交", c.durationMinutes ?? "", c.objectiveScore, c.subjectiveScore, c.totalScore, c.status, c.abilityLevel || "待评分"])]);
    return new NextResponse(content, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=candidates.csv" } });
  }
  const positions = await prisma.candidate.findMany({ distinct: ["position"], select: { position: true } });
  return NextResponse.json({ candidates: rows, positions: positions.map((x) => x.position) });
}
