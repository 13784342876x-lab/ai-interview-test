import { NextResponse } from "next/server";
import { inspectExistingCandidateExam } from "@/lib/exam-service";
import { preflightExamSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const parsed = preflightExamSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "请完整填写信息并确认安全合规声明" }, { status: 400 });
  }
  if (parsed.data.examCode !== (process.env.EXAM_CODE || "AI2026")) {
    return NextResponse.json({ error: "考试码无效" }, { status: 400 });
  }

  const result = await inspectExistingCandidateExam(parsed.data.examCode, parsed.data.identifier);
  return NextResponse.json(result);
}
