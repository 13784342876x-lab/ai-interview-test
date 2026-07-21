type QuestionType = "SINGLE" | "MULTIPLE" | "TRUE_FALSE" | "SCENARIO_CHOICE" | "LONG_TEXT" | "CODING_SUBMISSION" | string;

export function questionTypeInfo(type: QuestionType) {
  if (type === "MULTIPLE") return { label: "多选题", hint: "本题有多个正确答案，请选择所有符合条件的选项。", category: "客", categoryLabel: "客观题", tone: "blue" };
  if (type === "TRUE_FALSE") return { label: "判断题", hint: "请判断题目描述是否正确。", category: "客", categoryLabel: "客观题", tone: "blue" };
  if (type === "LONG_TEXT") return { label: "主观题", hint: "本题提交后由面试官人工评分。", category: "主", categoryLabel: "主观题", tone: "amber" };
  if (type === "CODING_SUBMISSION") return { label: "文件提交题", hint: "可提交链接，附件支持 ZIP、HTML、PDF、PNG、JPG，单个文件最大 20MB。", category: "文", categoryLabel: "文件提交题", tone: "violet" };
  return { label: "单选题", hint: "本题只有一个正确答案。", category: "客", categoryLabel: "客观题", tone: "blue" };
}

export function QuestionTypeBadge({ type }: { type: QuestionType }) {
  const info = questionTypeInfo(type);
  const classes = info.tone === "amber"
    ? "border-amber-200 bg-amber-50 text-amber-800"
    : info.tone === "violet" ? "border-violet-200 bg-violet-50 text-violet-700" : "border-blue-200 bg-blue-50 text-blue-700";
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${classes}`}>{info.label}</span>;
}
