export const EXAM_PARTS = [
  {
    id: "SINGLE_CHOICE",
    title: "第一部分：单选题",
    navLabel: "单选题",
    description: "每题只有一个正确答案，请选择最符合要求的一项。",
    types: ["SINGLE", "SCENARIO_CHOICE"],
  },
  {
    id: "MULTIPLE_CHOICE",
    title: "第二部分：多选题",
    navLabel: "多选题",
    description: "每题有一个或多个正确答案，请选择所有符合要求的选项。",
    types: ["MULTIPLE"],
  },
  {
    id: "TRUE_FALSE",
    title: "第三部分：判断题",
    navLabel: "判断题",
    description: "请判断以下说法是否正确。",
    types: ["TRUE_FALSE"],
  },
  {
    id: "SUBJECTIVE",
    title: "第四部分：主观题",
    navLabel: "主观题",
    description: "请结合题目要求作答。该部分提交后由面试官人工评分。",
    types: ["LONG_TEXT"],
  },
  {
    id: "AI_BUILD",
    title: "第五部分：AI 应用搭建题",
    navLabel: "AI 应用搭建题",
    description: "请借助任意 AI 编程或应用搭建工具，根据要求完成一个可运行的小型应用。该部分由面试官人工评分。",
    types: ["CODING_SUBMISSION"],
  },
] as const;

export type ExamPartId = (typeof EXAM_PARTS)[number]["id"];
export type OrderedQuestion = { id?: string; type: string; order: number };

export function examPartForType(type: string) {
  return EXAM_PARTS.find((part) => (part.types as readonly string[]).includes(type)) ?? EXAM_PARTS[3];
}

export function compareExamQuestions(a: OrderedQuestion, b: OrderedQuestion) {
  const partA = EXAM_PARTS.findIndex((part) => (part.types as readonly string[]).includes(a.type));
  const partB = EXAM_PARTS.findIndex((part) => (part.types as readonly string[]).includes(b.type));
  const rankA = partA === -1 ? EXAM_PARTS.length : partA;
  const rankB = partB === -1 ? EXAM_PARTS.length : partB;
  return rankA - rankB || a.order - b.order || String(a.id ?? "").localeCompare(String(b.id ?? ""));
}

export function sortExamQuestions<T extends OrderedQuestion>(questions: T[]) {
  return [...questions].sort(compareExamQuestions);
}
