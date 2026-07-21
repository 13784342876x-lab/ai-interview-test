import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AnswerField } from "@/components/exam-workspace";
import { EXAM_PARTS, examPartForType, sortExamQuestions } from "@/lib/question-order";

const baseQuestion = { id: "question", title: "测试题", prompt: "请选择", score: 1, order: 1, options: ["甲", "乙"] };
const noop = () => undefined;

describe("候选人按题型组织试卷", () => {
  it("按单选、多选、判断、主观、AI 应用搭建题定义五个部分", () => {
    expect(EXAM_PARTS.map((part) => part.navLabel)).toEqual(["单选题", "多选题", "判断题", "主观题", "AI 应用搭建题"]);
    expect(EXAM_PARTS[0].description).toBe("每题只有一个正确答案，请选择最符合要求的一项。");
    expect(EXAM_PARTS[1].description).toContain("选择所有符合要求的选项");
    expect(EXAM_PARTS[4].description).toContain("AI 编程或应用搭建工具");
    expect(examPartForType("SCENARIO_CHOICE").id).toBe("SINGLE_CHOICE");
    expect(examPartForType("CODING_SUBMISSION").id).toBe("AI_BUILD");
  });

  it("共享排序逻辑始终把 AI 应用搭建题放在最后", () => {
    const sorted = sortExamQuestions([
      { id: "coding", type: "CODING_SUBMISSION", order: 1 },
      { id: "subjective", type: "LONG_TEXT", order: 50 },
      { id: "multiple", type: "MULTIPLE", order: 60 },
      { id: "single", type: "SINGLE", order: 70 },
      { id: "judge", type: "TRUE_FALSE", order: 80 },
    ]);
    expect(sorted.map((question) => question.id)).toEqual(["single", "multiple", "judge", "subjective", "coding"]);
  });

  it("单选使用 Radio，多选使用 Checkbox", () => {
    const single = renderToStaticMarkup(createElement(AnswerField, { question: { ...baseQuestion, type: "SINGLE" }, value: "", onChange: noop, uploads: [], onUploads: noop }));
    const multiple = renderToStaticMarkup(createElement(AnswerField, { question: { ...baseQuestion, type: "MULTIPLE" }, value: [], onChange: noop, uploads: [], onUploads: noop }));
    expect(single).toContain('type="radio"');
    expect(multiple).toContain('type="checkbox"');
  });

  it("题目卡片不再使用逐题 Badge，导航不再显示客主文缩写", () => {
    const source = readFileSync("src/components/exam-workspace.tsx", "utf8");
    expect(source).not.toContain("QuestionTypeBadge");
    expect(source).not.toContain("typeInfo.category");
    expect(source).not.toContain("SECTIONS[question.section]");
    expect(source).toContain('aria-label="按题型分组的答题导航"');
  });
});
