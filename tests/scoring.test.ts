import { describe, expect, it } from "vitest";
import { abilityLevel, abilityTags, normalizeAnswer, scoreObjectiveAnswers } from "@/lib/scoring";

describe("客观题评分", () => {
  it("支持单选、多选无序比较和未答题", () => {
    const questions = [
      { id: "a", score: 2, correctAnswer: JSON.stringify("正确") },
      { id: "b", score: 3, correctAnswer: JSON.stringify(["甲", "乙"]) },
      { id: "c", score: 1, correctAnswer: JSON.stringify(true) },
    ];
    const answers = [
      { questionId: "a", value: JSON.stringify("正确") },
      { questionId: "b", value: JSON.stringify(["乙", "甲"]) },
    ];
    expect(scoreObjectiveAnswers(questions, answers).total).toBe(5);
    expect(normalizeAnswer(["乙", "甲"])).toEqual(["乙", "甲"]);
  });
  it("多选题必须全部选对，少选、错选和多选均为 0 分", () => {
    const q = [{ id: "x", score: 2, correctAnswer: JSON.stringify(["甲", "乙"]) }];
    expect(scoreObjectiveAnswers(q, [{ questionId: "x", value: JSON.stringify(["甲"]) }]).total).toBe(0);
    expect(scoreObjectiveAnswers(q, [{ questionId: "x", value: JSON.stringify(["甲", "丙"]) }]).total).toBe(0);
    expect(scoreObjectiveAnswers(q, [{ questionId: "x", value: JSON.stringify(["甲", "乙", "丙"]) }]).total).toBe(0);
    expect(scoreObjectiveAnswers(q, [{ questionId: "x", value: JSON.stringify(["乙", "甲"]) }]).total).toBe(2);
  });
  it("生成等级与能力标签，但不生成录用结论", () => {
    expect(abilityLevel(85)).toBe("熟练使用");
    expect(abilityLevel(70)).toBe("基本会用");
    expect(abilityLevel(60)).toBe("初步接触");
    expect(abilityLevel(59.5)).toBe("需要培训");
    expect(abilityTags({ BASICS: 13, OFFICE: 21, VERIFICATION: 8, CODING: 22, SAFETY: 7 })).toContain("安全合规存在风险");
  });
});
