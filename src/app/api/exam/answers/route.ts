import { NextResponse } from "next/server";
import { candidateSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveAnswerSchema } from "@/lib/validation";
import { finalizeExpiredExams } from "@/lib/exam-service";
import { CURRENT_EXAM_VERSION, normalizeExamVersion, questionIdsForVersion } from "@/lib/exam-version";
import { serviceUnavailable } from "@/lib/api-response";

function clean(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/\u0000/g, "").slice(0, 50000);
  if (Array.isArray(value)) return value.slice(0, 100).map(clean);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).slice(0, 50).map(([k, v]) => [k.slice(0, 100), clean(v)]));
  return value;
}

export async function PUT(request: Request) {
  try {
    const candidateId = await candidateSession();
    if (!candidateId) return NextResponse.json({ error: "考试会话已失效" }, { status: 401 });
    const now = new Date();
    await finalizeExpiredExams(now);
    const parsed = saveAnswerSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "答案格式无效" }, { status: 400 });
    const candidate = await prisma.candidate.findUnique({ where: { id: candidateId } });
    if (!candidate) return NextResponse.json({ error: "答卷不存在" }, { status: 404 });
    if (candidate.submittedAt) return NextResponse.json({ error: candidate.submissionMode === "TIMEOUT" ? "考试已于倒计时结束时自动提交" : "考试已提交，答案已锁定" }, { status: 409 });
    if (candidate.status === "ABANDONED" || candidate.invalidatedAt || candidate.expiresAt <= now) return NextResponse.json({ error: "考试时间已结束，不能继续修改" }, { status: 409 });
    if (!questionIdsForVersion(candidate.examVersion).includes(parsed.data.questionId)) {
      return NextResponse.json({ error: "题目不属于当前试卷" }, { status: 400 });
    }
    const question = await prisma.question.findFirst({ where: { id: parsed.data.questionId, enabled: true } });
    if (!question) return NextResponse.json({ error: "题目不存在或已停用" }, { status: 404 });
    let cleaned = clean(parsed.data.value);
    if (question.type === "CODING_SUBMISSION" && normalizeExamVersion(candidate.examVersion) === CURRENT_EXAM_VERSION) {
      const source = cleaned && typeof cleaned === "object" && !Array.isArray(cleaned)
        ? cleaned as Record<string, unknown>
        : {};
      cleaned = { links: source.links ?? "", tools: source.tools ?? "", readme: source.readme ?? "" };
    }
    const value = JSON.stringify(cleaned);
    if (value.length > 100000) return NextResponse.json({ error: "答案内容过长" }, { status: 400 });
    const [answer] = await prisma.$transaction([
      prisma.answer.upsert({
        where: { candidateId_questionId: { candidateId, questionId: question.id } },
        update: { value }, create: { candidateId, questionId: question.id, value },
      }),
      prisma.candidate.update({ where: { id: candidateId }, data: { lastActiveAt: now } }),
    ]);
    return NextResponse.json({ savedAt: answer.savedAt });
  } catch {
    return serviceUnavailable("答案保存暂时不可用，请稍后重试");
  }
}
