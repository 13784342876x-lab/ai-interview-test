import { NextResponse } from "next/server";
import { startExamSchema } from "@/lib/validation";
import { setCandidateSession } from "@/lib/auth";
import { startOrResumeCandidate } from "@/lib/exam-service";
import { phoneLast4ValidationError } from "@/lib/phone-last4";
import { serviceUnavailable } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = startExamSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: phoneLast4ValidationError(body?.phoneLast4) || "请完整填写信息并确认安全声明与连续计时规则" }, { status: 400 });
    const data = parsed.data;
    if (data.examCode !== (process.env.EXAM_CODE || "AI2026")) {
      return NextResponse.json({ error: "考试码无效" }, { status: 400 });
    }

    const result = await startOrResumeCandidate(data);
    await setCandidateSession(result.candidate.id);
    if (result.state === "EXPIRED_EMPTY") {
      return NextResponse.json({ error: "该考试已结束，且未检测到有效作答，不能重新开始" }, { status: 410 });
    }
    return NextResponse.json({
      id: result.candidate.id,
      resumed: result.state === "RESUMED",
      submitted: result.state === "SUBMITTED",
      submissionMode: result.candidate.submissionMode,
    }, { status: result.created ? 201 : 200 });
  } catch {
    return serviceUnavailable("开考服务暂时不可用，请稍后重试");
  }
}
