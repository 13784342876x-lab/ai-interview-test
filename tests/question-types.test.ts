import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AnswerField, candidateQuestionHeading, isQuestionAnswered } from "@/components/exam-workspace";
import { EXAM_PARTS, examPartForType, sortExamQuestions } from "@/lib/question-order";

const baseQuestion = { id: "question", title: "测试题", prompt: "请选择", score: 1, order: 1, options: ["甲", "乙"] };
const noop = () => undefined;

describe("候选人按题型组织试卷", () => {
  it("按单选、多选、判断、主观、AI 应用定义五个部分", () => {
    expect(EXAM_PARTS.map((part) => part.navLabel)).toEqual(["单选题", "多选题", "判断题", "主观题", "AI 应用"]);
    expect(EXAM_PARTS[0].description).toBe("每题只有一个正确答案，请选择最符合要求的一项。");
    expect(EXAM_PARTS[1].description).toContain("选择所有符合要求的选项");
    expect(EXAM_PARTS[4].description).toContain("AI 编程或应用搭建工具");
    expect(examPartForType("SCENARIO_CHOICE").id).toBe("SINGLE_CHOICE");
    expect(examPartForType("CODING_SUBMISSION").id).toBe("AI_BUILD");
  });

  it("共享排序逻辑始终把 AI 应用放在最后", () => {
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

  it("考试进行中注册原生离开提醒，提交后由 effect 清理", () => {
    const source = readFileSync("src/components/exam-workspace.tsx", "utf8");
    expect(source).toContain('window.addEventListener("beforeunload", warnBeforeLeaving)');
    expect(source).toContain('window.removeEventListener("beforeunload", warnBeforeLeaving)');
    expect(source).toContain("if (!candidate || candidate.submittedAt) return");
  });

  it("开考前使用二次确认弹窗，取消时不会调用开考接口", () => {
    const source = readFileSync("src/components/candidate-start.tsx", "utf8");
    expect(source).not.toContain("setContinuousConfirmed");
    expect(source).not.toContain("请先确认考试计时不可暂停");
    expect(source).toContain('fetch("/api/exam/preflight"');
    expect(source).toContain('fetch("/api/exam/start"');
    expect(source.indexOf('fetch("/api/exam/preflight"')).toBeLessThan(source.indexOf('fetch("/api/exam/start"'));
    expect(source).toContain("考试开始确认");
    expect(source).toContain("继续上次考试");
    expect(source).toContain("返回检查");
    expect(source).toContain("确认开始考试");
    expect(source).toContain("正在进入考试……");
    expect(source).toContain('role="dialog"');
    expect(source).toContain('aria-modal="true"');
  });

  it("候选人标题只显示连续题号和题型，不显示内部短标题或部分名称", () => {
    expect(candidateQuestionHeading(1, "SINGLE")).toBe("第 1 题 · 单选题");
    expect(candidateQuestionHeading(11, "MULTIPLE")).toBe("第 11 题 · 多选题");
    expect(candidateQuestionHeading(24, "CODING_SUBMISSION")).toBe("第 24 题 · AI 应用");
    const source = readFileSync("src/components/exam-workspace.tsx", "utf8");
    expect(source).not.toContain("currentPart.title");
    expect(source).not.toContain("question.title");
    expect(source).not.toContain("isPartStart");
  });

  it("新版 AI 应用只展示所需字段，链接和附件至少完成一项", () => {
    const codingQuestion = { ...baseQuestion, type: "CODING_SUBMISSION" };
    const html = renderToStaticMarkup(createElement(AnswerField, { question: codingQuestion, value: {}, onChange: noop, uploads: [], onUploads: noop, examVersion: "v2" }));
    expect(html).toContain("在线网页 / Git 仓库链接");
    expect(html).toContain("使用的 AI 编程工具");
    expect(html).toContain("README / 使用说明与测试方法");
    expect(html).toContain("作品附件");
    for (const removed of ["AI 生成了哪些部分", "自己修改了哪些部分", "遇到的错误及解决过程", "当前还存在的问题", "是否使用外部代码或组件"]) expect(html).not.toContain(removed);
    expect(isQuestionAnswered(codingQuestion, {}, [])).toBe(false);
    expect(isQuestionAnswered(codingQuestion, { links: "不是链接" }, [])).toBe(false);
    expect(isQuestionAnswered(codingQuestion, { links: "https://example.com" }, [])).toBe(true);
    expect(isQuestionAnswered(codingQuestion, {}, [{ id: "u", originalName: "work.zip", size: 10 }])).toBe(true);
  });
});
