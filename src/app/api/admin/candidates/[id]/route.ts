import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params;
  const candidate = await prisma.candidate.findUnique({
    where: { id },
    include: { answers: { include: { question: true }, orderBy: { question: { order: "asc" } } }, uploads: true, grades: true },
  });
  if (!candidate) return NextResponse.json({ error: "候选人不存在" }, { status: 404 });
  return NextResponse.json({ candidate: {
    ...candidate,
    aiTools: JSON.parse(candidate.aiTools), abilityTags: JSON.parse(candidate.abilityTags),
    answers: candidate.answers.map((a) => ({ ...a, value: JSON.parse(a.value), question: { ...a.question, options: a.question.options ? JSON.parse(a.question.options) : null, correctAnswer: a.question.correctAnswer ? JSON.parse(a.question.correctAnswer) : null } })),
    grades: candidate.grades.map((g) => ({ ...g, riskTags: JSON.parse(g.riskTags) })),
  } });
}
