import { NextResponse } from "next/server";
import { inspectExistingCandidateExam } from "@/lib/exam-service";
import { preflightExamSchema } from "@/lib/validation";
import { phoneLast4ValidationError } from "@/lib/phone-last4";
import { serviceUnavailable } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = preflightExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: phoneLast4ValidationError(body?.phoneLast4) || "请完整填写信息并确认安全合规声明" }, { status: 400 });
    }
    if (parsed.data.examCode !== (process.env.EXAM_CODE || "AI2026")) {
      return NextResponse.json({ error: "考试码无效" }, { status: 400 });
    }

    const result = await inspectExistingCandidateExam(parsed.data.examCode, parsed.data.phoneLast4);
    return NextResponse.json(result);
  } catch {
    return serviceUnavailable("考试状态检查暂时不可用，请稍后重试");
  }
}
