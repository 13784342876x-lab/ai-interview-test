import { CURRENT_EXAM_VERSION, normalizeExamVersion } from "@/lib/exam-version";

type ObjectiveQuestion = { id: string; score: number; correctAnswer: string | null };
type SubmittedAnswer = { questionId: string; value: string };

export function normalizeAnswer(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).sort();
  if (typeof value === "boolean") return [String(value)];
  if (value === null || value === undefined || value === "") return [];
  return [String(value)];
}

export function scoreObjectiveAnswers(questions: ObjectiveQuestion[], answers: SubmittedAnswer[]) {
  const answerMap = new Map(answers.map((a) => [a.questionId, a.value]));
  const scores = new Map<string, number>();
  let total = 0;
  for (const question of questions) {
    if (!question.correctAnswer) continue;
    const expected = normalizeAnswer(JSON.parse(question.correctAnswer));
    const raw = answerMap.get(question.id);
    const actual = raw ? normalizeAnswer(JSON.parse(raw)) : [];
    const correct = expected.length === actual.length && expected.every((v, i) => v === actual[i]);
    const value = correct ? question.score : 0;
    scores.set(question.id, value);
    total += value;
  }
  return { total, scores };
}

export function abilityLevel(score: number) {
  if (score >= 85) return "熟练使用";
  if (score >= 70) return "基本会用";
  if (score >= 60) return "初步接触";
  return "需要培训";
}

export function abilityTags(moduleScores: Record<string, number>, examVersion?: string | null) {
  const tags: string[] = [];
  if (normalizeExamVersion(examVersion) !== CURRENT_EXAM_VERSION) {
    if ((moduleScores.BASICS || 0) >= 12) tags.push("工具选择能力较强");
    if ((moduleScores.OFFICE || 0) >= 20) tags.push("办公应用能力较强");
    if ((moduleScores.VERIFICATION || 0) < 12) tags.push("结果核验能力不足");
    if ((moduleScores.OFFICE || 0) < 15) tags.push("需关注对 AI 原始输出的依赖");
    if ((moduleScores.CODING || 0) >= 20) tags.push("Vibe Coding 能力较强");
    if ((moduleScores.SAFETY || 0) < 9) tags.push("安全合规存在风险");
    return tags;
  }
  if ((moduleScores.BASICS || 0) >= 12) tags.push("工具选择能力较强");
  if ((moduleScores.OFFICE || 0) >= 8) tags.push("办公应用能力较强");
  if ((moduleScores.VERIFICATION || 0) < 7) tags.push("结果核验能力不足");
  if ((moduleScores.OFFICE || 0) < 6) tags.push("需关注对 AI 原始输出的依赖");
  if ((moduleScores.CODING || 0) >= 24) tags.push("AI 应用能力较强");
  if ((moduleScores.SAFETY || 0) < 13) tags.push("安全合规存在风险");
  return tags;
}
