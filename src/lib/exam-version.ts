export const LEGACY_EXAM_VERSION = "v1";
export const CURRENT_EXAM_VERSION = "v2";
export type ExamVersion = typeof LEGACY_EXAM_VERSION | typeof CURRENT_EXAM_VERSION;

export const LEGACY_EXAM_QUESTIONS = [
  ["basic-03", 1, 1], ["basic-04", 2, 1], ["basic-05", 3, 1],
  ["basic-06", 4, 1], ["basic-07", 5, 1], ["basic-10", 6, 1],
  ["basic-12", 7, 3], ["safety-01", 8, 2], ["safety-03", 9, 2],
  ["safety-04", 10, 2], ["basic-01", 11, 1], ["basic-09", 12, 1],
  ["basic-11", 13, 2], ["safety-02", 14, 2], ["basic-02", 15, 1],
  ["basic-08", 16, 1], ["safety-05", 17, 2], ["office-01", 18, 25],
  ["verify-01", 19, 20], ["safety-06", 20, 5], ["coding-01", 21, 25],
] as const;

export const CURRENT_EXAM_QUESTION_IDS = [
  "basic-03", "basic-04", "basic-05", "basic-06", "basic-07", "basic-10", "basic-12",
  "safety-01", "safety-03", "safety-04", "basic-01", "basic-09", "basic-11", "safety-02",
  "verify-multiple-01", "basic-02", "basic-08", "safety-05", "safety-07", "coding-judge-01",
  "office-01", "verify-01", "safety-06", "coding-01",
] as const;

const legacyMeta = new Map<string, { order: number; score: number }>(
  LEGACY_EXAM_QUESTIONS.map(([id, order, score]) => [id, { order, score }]),
);

export function normalizeExamVersion(version?: string | null): ExamVersion {
  return version === LEGACY_EXAM_VERSION ? LEGACY_EXAM_VERSION : CURRENT_EXAM_VERSION;
}

export function questionIdsForVersion(version?: string | null): readonly string[] {
  return normalizeExamVersion(version) === CURRENT_EXAM_VERSION
    ? CURRENT_EXAM_QUESTION_IDS
    : LEGACY_EXAM_QUESTIONS.map(([id]) => id);
}

export function objectiveMaxForVersion(version?: string | null) {
  return normalizeExamVersion(version) === CURRENT_EXAM_VERSION ? 40 : 25;
}

export function projectQuestionForVersion<T extends { id: string; order: number; score: number; prompt?: string; context?: string | null }>(
  question: T,
  version?: string | null,
): T {
  if (normalizeExamVersion(version) === CURRENT_EXAM_VERSION) return question;
  const legacy = legacyMeta.get(question.id);
  if (!legacy) return question;
  const codingLegacy = question.id === "coding-01" ? {
    prompt: "借助任意 AI 编程工具制作简单网页：多行输入、添加反馈、表格展示内容/分类/优先级/状态，支持新增、编辑、删除、导出 CSV，处理空输入且页面可打开。可提交在线链接、Git 链接和允许格式的文件。请说明工具、AI 生成部分、人工修改、错误、测试、遗留问题及外部代码/组件。",
    context: "上传仅支持 ZIP、HTML、PDF、PNG、JPG，单文件最大 20MB。系统不会执行上传代码。",
  } : {};
  return { ...question, ...legacy, ...codingLegacy };
}
