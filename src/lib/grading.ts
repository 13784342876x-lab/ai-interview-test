import { CURRENT_EXAM_VERSION, normalizeExamVersion } from "@/lib/exam-version";

export type ManualModuleId = "OFFICE" | "VERIFICATION" | "CODING" | "SAFETY";
export type GradingStatus = "PENDING" | "GRADING" | "GRADED";
export type GradeLike = { module: string; score: number; breakdown?: string | Record<string, number> | null };
export type GradingCriterion = { id: string; label: string; maxScore: number };
export type GradingModuleDefinition = {
  id: ManualModuleId;
  label: string;
  shortLabel: string;
  maxScore: number;
  criteria: readonly GradingCriterion[];
};

export const MANUAL_GRADING_MODULES: readonly GradingModuleDefinition[] = [
  {
    id: "OFFICE", label: "AI 协助办公实操", shortLabel: "办公实操", maxScore: 10,
    criteria: [
      { id: "information", label: "信息完整性", maxScore: 2 },
      { id: "distinction", label: "事实与待确认信息区分", maxScore: 2 },
      { id: "usability", label: "输出可用性", maxScore: 2 },
      { id: "manualChanges", label: "人工修改情况", maxScore: 2 },
      { id: "verification", label: "验证过程", maxScore: 2 },
    ],
  },
  {
    id: "VERIFICATION", label: "AI 结果核验与修正", shortLabel: "结果核验", maxScore: 10,
    criteria: [
      { id: "errors", label: "发现错误数量", maxScore: 3 },
      { id: "classification", label: "问题分类准确性", maxScore: 2 },
      { id: "revision", label: "修正结果质量", maxScore: 3 },
      { id: "confirmation", label: "核验和确认方法", maxScore: 2 },
    ],
  },
  {
    id: "CODING", label: "AI 应用（Vibe Coding 实操）", shortLabel: "AI 应用", maxScore: 30,
    criteria: [
      { id: "runnable", label: "作品可以正常打开或运行", maxScore: 6 },
      { id: "core", label: "核心功能完成情况", maxScore: 10 },
      { id: "edgeCases", label: "异常输入和基本数据处理", maxScore: 4 },
      { id: "interaction", label: "页面结构与操作体验", maxScore: 4 },
      { id: "documentation", label: "README、使用说明和测试方法", maxScore: 4 },
      { id: "security", label: "安全性", maxScore: 2 },
    ],
  },
  {
    id: "SAFETY", label: "安全合规情景分析", shortLabel: "安全情景", maxScore: 10,
    criteria: [
      { id: "risks", label: "风险识别", maxScore: 4 },
      { id: "response", label: "处置与通知", maxScore: 3 },
      { id: "prevention", label: "预防措施", maxScore: 3 },
    ],
  },
];

export const LEGACY_MANUAL_GRADING_MODULES: readonly GradingModuleDefinition[] = [
  {
    id: "OFFICE", label: "AI 协助办公实操", shortLabel: "办公实操", maxScore: 25,
    criteria: [
      { id: "information", label: "信息完整性", maxScore: 6 },
      { id: "distinction", label: "事实与待确认信息区分", maxScore: 6 },
      { id: "usability", label: "输出可用性", maxScore: 5 },
      { id: "manualChanges", label: "人工修改情况", maxScore: 4 },
      { id: "verification", label: "验证过程", maxScore: 4 },
    ],
  },
  {
    id: "VERIFICATION", label: "AI 结果核验与修正", shortLabel: "结果核验", maxScore: 20,
    criteria: [
      { id: "errors", label: "发现错误数量", maxScore: 6 },
      { id: "classification", label: "问题分类准确性", maxScore: 4 },
      { id: "revision", label: "修正结果质量", maxScore: 5 },
      { id: "confirmation", label: "核验和确认方法", maxScore: 5 },
    ],
  },
  {
    id: "CODING", label: "AI 应用（Vibe Coding 实操）", shortLabel: "AI 应用", maxScore: 25,
    criteria: [
      { id: "runnable", label: "页面可以运行", maxScore: 5 },
      { id: "core", label: "核心功能完成", maxScore: 8 },
      { id: "edgeCases", label: "异常输入处理", maxScore: 3 },
      { id: "interaction", label: "页面和交互", maxScore: 3 },
      { id: "debugging", label: "调试及验证说明", maxScore: 4 },
      { id: "security", label: "安全性", maxScore: 2 },
    ],
  },
  {
    id: "SAFETY", label: "安全合规情景分析", shortLabel: "安全情景", maxScore: 5,
    criteria: [
      { id: "risks", label: "风险识别", maxScore: 2 },
      { id: "response", label: "处置与通知", maxScore: 2 },
      { id: "prevention", label: "预防措施", maxScore: 1 },
    ],
  },
];

export function manualGradingModules(examVersion?: string | null) {
  return normalizeExamVersion(examVersion) === CURRENT_EXAM_VERSION
    ? MANUAL_GRADING_MODULES
    : LEGACY_MANUAL_GRADING_MODULES;
}

export function moduleDefinition(moduleId: string, examVersion?: string | null) {
  return manualGradingModules(examVersion).find((item) => item.id === moduleId);
}

export function parseBreakdown(value: GradeLike["breakdown"]): Record<string, number> {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function isGradeComplete(grade?: GradeLike | null, examVersion?: string | null) {
  if (!grade) return false;
  const definition = moduleDefinition(grade.module, examVersion);
  if (!definition) return false;
  const breakdown = parseBreakdown(grade.breakdown);
  const keys = Object.keys(breakdown);
  if (keys.length === 0) return Number.isFinite(grade.score); // 兼容旧版仅保存模块总分的评分。
  return definition.criteria.every((criterion) => {
    const value = breakdown[criterion.id];
    return Number.isFinite(value) && value >= 0 && value <= criterion.maxScore;
  });
}

export function gradingProgress(grades: GradeLike[], examVersion?: string | null) {
  const definitions = manualGradingModules(examVersion);
  const completed = definitions.filter((definition) =>
    isGradeComplete(grades.find((grade) => grade.module === definition.id), examVersion),
  ).length;
  const started = definitions.filter((definition) => grades.some((grade) => grade.module === definition.id)).length;
  const status: GradingStatus = completed === definitions.length
    ? "GRADED"
    : started > 0 ? "GRADING" : "PENDING";
  return { completed, total: definitions.length, started, status };
}

export function gradingStatusLabel(status: GradingStatus) {
  return status === "GRADED" ? "已评分" : status === "GRADING" ? "评分中" : "待评分";
}

export function validateBreakdown(moduleId: string, raw: unknown, examVersion?: string | null) {
  const definition = moduleDefinition(moduleId, examVersion);
  if (!definition) return { ok: false as const, error: "评分模块无效" };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false as const, error: "请填写分项得分" };
  const source = raw as Record<string, unknown>;
  const breakdown: Record<string, number> = {};
  for (const criterion of definition.criteria) {
    const value = source[criterion.id];
    if (value === undefined || value === null || value === "") continue;
    const score = Number(value);
    if (!Number.isFinite(score) || score < 0 || score > criterion.maxScore) {
      return { ok: false as const, error: `${criterion.label}必须在 0—${criterion.maxScore} 分之间` };
    }
    breakdown[criterion.id] = score;
  }
  if (Object.keys(breakdown).length === 0) return { ok: false as const, error: "请至少填写一个分项得分" };
  const score = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  if (score > definition.maxScore) return { ok: false as const, error: `模块总分不能超过 ${definition.maxScore} 分` };
  const complete = definition.criteria.every((criterion) => breakdown[criterion.id] !== undefined);
  return { ok: true as const, breakdown, score, complete };
}

type DashboardCandidate = {
  submittedAt: Date | string | null;
  totalScore: number;
  examVersion?: string | null;
  grades: GradeLike[];
};

export function gradingDashboardSummary(candidates: DashboardCandidate[]) {
  const submitted = candidates.filter((candidate) => candidate.submittedAt);
  const states = submitted.map((candidate) => ({
    candidate,
    progress: gradingProgress(candidate.grades, candidate.examVersion),
  }));
  const graded = states.filter((item) => item.progress.status === "GRADED");
  const totals = graded.map((item) => item.candidate.totalScore);
  const average = totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length * 10) / 10 : 0;
  return {
    submitted: submitted.length,
    pending: states.filter((item) => item.progress.status === "PENDING").length,
    grading: states.filter((item) => item.progress.status === "GRADING").length,
    graded: graded.length,
    unsubmitted: candidates.length - submitted.length,
    average,
    highest: totals.length ? Math.max(...totals) : 0,
    lowest: totals.length ? Math.min(...totals) : 0,
  };
}
