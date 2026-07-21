import { NextResponse } from "next/server";
import { candidateSession } from "@/lib/auth";
import {
  EmptyExpiredExamError,
  ExamSubmissionError,
  finalizeExpiredExams,
  submitCandidate,
} from "@/lib/exam-service";

export async function POST() {
  const id = await candidateSession();
  if (!id) return NextResponse.json({ error: "考试会话已失效" }, { status: 401 });
  const now = new Date();
  await finalizeExpiredExams(now);
  try {
    const candidate = await submitCandidate(id, "MANUAL", now);
    return NextResponse.json({
      status: candidate.status,
      submittedAt: candidate.submittedAt,
      submissionMode: candidate.submissionMode,
    });
  } catch (error) {
    if (error instanceof ExamSubmissionError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof EmptyExpiredExamError) return NextResponse.json({ error: error.message }, { status: 410 });
    return NextResponse.json({ error: "提交失败，请稍后重试" }, { status: 500 });
  }
}
