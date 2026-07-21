import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuestionTypeBadge, questionTypeInfo } from "@/components/question-type";

describe("候选人题型提示", () => {
  it("显示单选题中文标签和唯一答案提示", () => {
    expect(renderToStaticMarkup(createElement(QuestionTypeBadge, { type: "SINGLE" }))).toContain("单选题");
    expect(questionTypeInfo("SINGLE").hint).toBe("本题只有一个正确答案。");
  });
  it("显示多选题中文标签和多答案提示", () => {
    expect(renderToStaticMarkup(createElement(QuestionTypeBadge, { type: "MULTIPLE" }))).toContain("多选题");
    expect(questionTypeInfo("MULTIPLE").hint).toContain("选择所有符合条件的选项");
  });
  it("主观题和文件题明确人工评分与上传限制", () => {
    expect(questionTypeInfo("LONG_TEXT").hint).toContain("面试官人工评分");
    expect(questionTypeInfo("CODING_SUBMISSION").hint).toContain("20MB");
  });
});
