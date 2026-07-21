import { NextResponse } from "next/server";
import { candidateSession } from "@/lib/auth";
import { ExamSubmissionError, submitCandidate } from "@/lib/exam-service";

export async function POST() {
  const id = await candidateSession();
  if (!id) return NextResponse.json({ error: "考试会话已失效" }, { status: 401 });
  try {
    const candidate = await submitCandidate(id);
    return NextResponse.json({ status: candidate.status, submittedAt: candidate.submittedAt });
  } catch (error) {
    if (error instanceof ExamSubmissionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "提交失败，请稍后重试" }, { status: 500 });
  }
}
