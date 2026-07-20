import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const candidates = await prisma.candidate.findMany({ include: { answers: { include: { question: true } }, grades: true }, orderBy: { submittedAt: "desc" } });
  const submitted = candidates.filter((c) => c.submittedAt);
  const totals = submitted.map((c) => c.totalScore);
  const avg = (values: number[]) => values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10 : 0;
  const moduleScores = { BASICS: [] as number[], OFFICE: [] as number[], VERIFICATION: [] as number[], CODING: [] as number[], SAFETY: [] as number[] };
  for (const c of submitted) {
    const scores: Record<string, number> = { BASICS: 0, OFFICE: 0, VERIFICATION: 0, CODING: 0, SAFETY: 0 };
    c.answers.forEach((a) => { scores[a.question.section] += a.score || 0; });
    c.grades.forEach((g) => { scores[g.module] += g.score; });
    Object.keys(moduleScores).forEach((key) => moduleScores[key as keyof typeof moduleScores].push(scores[key]));
  }
  const distribution = [
    { label: "85—100", count: totals.filter((s) => s >= 85).length },
    { label: "70—84", count: totals.filter((s) => s >= 70 && s < 85).length },
    { label: "60—69", count: totals.filter((s) => s >= 60 && s < 70).length },
    { label: "60 以下", count: totals.filter((s) => s < 60).length },
  ];
  return NextResponse.json({
    summary: { total: candidates.length, submitted: submitted.length, incomplete: candidates.length - submitted.length, average: avg(totals), highest: totals.length ? Math.max(...totals) : 0, lowest: totals.length ? Math.min(...totals) : 0 },
    moduleAverages: Object.fromEntries(Object.entries(moduleScores).map(([k, v]) => [k, avg(v)])),
    distribution,
    recent: submitted.slice(0, 8).map((c) => ({ id: c.id, name: c.name, position: c.position, submittedAt: c.submittedAt, totalScore: c.totalScore, status: c.status })),
  });
}
