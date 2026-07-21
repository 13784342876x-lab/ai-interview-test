import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizePhoneLast4Input, phoneLast4ValidationError } from "@/lib/phone-last4";
import { preflightExamSchema } from "@/lib/validation";

const validInput = {
  name: "张三",
  position: "客户成功经理",
  phoneLast4: "1234",
  examCode: "AI2026",
  aiTools: ["Codex"],
  aiExperience: "1—2 年",
  usedCodingAI: true,
  declaration: true as const,
};

describe("候选人手机号后四位", () => {
  it("新接口只接受 phoneLast4 的四位数字", () => {
    expect(preflightExamSchema.safeParse(validInput).success).toBe(true);
    for (const phoneLast4 of ["123", "12345", "12A4", "一二三四", " 1234", "1234 "]) {
      expect(preflightExamSchema.safeParse({ ...validInput, phoneLast4 }).success).toBe(false);
      expect(phoneLast4ValidationError(phoneLast4)).toBe("手机号后四位必须为4位数字");
    }
    expect(preflightExamSchema.safeParse({ ...validInput, phoneLast4: undefined }).success).toBe(false);
    expect(phoneLast4ValidationError(undefined)).toBe("请输入手机号后四位");
    expect(preflightExamSchema.safeParse({ ...validInput, phoneLast4: undefined, identifier: "C2026001" }).success).toBe(false);
  });

  it("输入时移除非数字并限制为四位", () => {
    expect(normalizePhoneLast4Input("12a三34 56")).toBe("1234");
    expect(normalizePhoneLast4Input("12345")).toBe("1234");
  });

  it("候选人页面使用新标题、字段名和输入属性", () => {
    const startSource = readFileSync("src/components/candidate-start.tsx", "utf8");
    const pageSource = readFileSync("src/app/page.tsx", "utf8");
    const layoutSource = readFileSync("src/app/layout.tsx", "utf8");
    const readme = readFileSync("README.md", "utf8");
    expect(startSource).toContain("手机号后四位 *");
    expect(startSource).toContain('name="phoneLast4"');
    expect(startSource).toContain('inputMode="numeric"');
    expect(startSource).toContain('maxLength={4}');
    expect(startSource).toContain('pattern="[0-9]{4}"');
    expect(startSource).toContain('placeholder="请输入4位数字"');
    for (const source of [startSource, pageSource, layoutSource, readme]) {
      expect(source).not.toContain("面试者 AI 使用能力测试");
      expect(source).not.toContain("手机号后四位 / 候选人编号");
      expect(source).not.toContain("C2026001");
    }
    expect(pageSource).toContain("AI 使用能力测试");
    expect(layoutSource).toContain('title: "AI 使用能力测试"');
  });
});
