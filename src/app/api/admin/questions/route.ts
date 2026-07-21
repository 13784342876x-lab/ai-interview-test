import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { safeText } from "@/lib/validation";
import { QuestionType, Section } from "@prisma/client";
import { sortExamQuestions } from "@/lib/question-order";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const questions = await prisma.question.findMany({ orderBy: { order: "asc" } });
  return NextResponse.json({ questions: sortExamQuestions(questions).map((q) => ({ ...q, options: q.options ? JSON.parse(q.options) : [], correctAnswer: q.correctAnswer ? JSON.parse(q.correctAnswer) : null })) });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const types = Object.values(QuestionType) as string[];
  const sections = Object.values(Section) as string[];
  if (!body || !types.includes(body.type) || !sections.includes(body.section) || !safeText(body.title, 200) || !safeText(body.prompt, 10000)) return NextResponse.json({ error: "题目信息不完整" }, { status: 400 });
  const score = Number(body.score); const order = Number(body.order);
  if (!Number.isFinite(score) || score < 0 || score > 100 || !Number.isInteger(order)) return NextResponse.json({ error: "分值或顺序无效" }, { status: 400 });
  const question = await prisma.question.create({ data: {
    section: body.section, type: body.type, title: safeText(body.title, 200), prompt: safeText(body.prompt, 10000), context: body.context ? safeText(body.context, 20000) : null,
    options: Array.isArray(body.options) ? JSON.stringify(body.options.map((x: unknown) => safeText(x, 500))) : null,
    correctAnswer: body.correctAnswer === undefined || body.correctAnswer === null ? null : JSON.stringify(body.correctAnswer), score, rubric: body.rubric ? safeText(body.rubric, 5000) : null, order, enabled: body.enabled !== false,
  } });
  return NextResponse.json({ question }, { status: 201 });
}
