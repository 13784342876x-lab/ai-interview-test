import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { safeText } from "@/lib/validation";
import { QuestionType, Section } from "@prisma/client";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params; const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "请求无效" }, { status: 400 });
  if (body.type !== undefined && !(Object.values(QuestionType) as string[]).includes(body.type)) return NextResponse.json({ error: "题型无效" }, { status: 400 });
  if (body.section !== undefined && !(Object.values(Section) as string[]).includes(body.section)) return NextResponse.json({ error: "能力模块无效" }, { status: 400 });
  if (body.score !== undefined && (!Number.isFinite(Number(body.score)) || Number(body.score) < 0 || Number(body.score) > 100)) return NextResponse.json({ error: "分值无效" }, { status: 400 });
  if (body.order !== undefined && !Number.isInteger(Number(body.order))) return NextResponse.json({ error: "顺序无效" }, { status: 400 });
  const question = await prisma.question.update({ where: { id }, data: {
    ...(body.type !== undefined ? { type: body.type } : {}),
    ...(body.section !== undefined ? { section: body.section } : {}),
    ...(body.title !== undefined ? { title: safeText(body.title, 200) } : {}),
    ...(body.prompt !== undefined ? { prompt: safeText(body.prompt, 10000) } : {}),
    ...(body.context !== undefined ? { context: body.context ? safeText(body.context, 20000) : null } : {}),
    ...(body.options !== undefined ? { options: Array.isArray(body.options) ? JSON.stringify(body.options.map((x: unknown) => safeText(x, 500))) : null } : {}),
    ...(body.correctAnswer !== undefined ? { correctAnswer: body.correctAnswer === null ? null : JSON.stringify(body.correctAnswer) } : {}),
    ...(body.score !== undefined ? { score: Math.max(0, Math.min(100, Number(body.score))) } : {}),
    ...(body.order !== undefined ? { order: Number(body.order) } : {}),
    ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
    ...(body.rubric !== undefined ? { rubric: body.rubric ? safeText(body.rubric, 5000) : null } : {}),
  } });
  return NextResponse.json({ question });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const { id } = await params;
  const answerCount = await prisma.answer.count({ where: { questionId: id } });
  if (answerCount) {
    await prisma.question.update({ where: { id }, data: { enabled: false } });
    return NextResponse.json({ disabled: true, message: "已有答卷引用该题，已改为停用" });
  }
  await prisma.question.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
