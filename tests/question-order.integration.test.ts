import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { examPartForType, sortExamQuestions } from "@/lib/question-order";
import { publicQuestions } from "@/lib/exam-service";

describe("固定试卷题型顺序", () => {
  it("数据库排序值连续、总分为 100，AI 应用搭建题为最后一题", async () => {
    const questions = sortExamQuestions(await prisma.question.findMany({ where: { enabled: true }, orderBy: { order: "asc" } }));
    expect(questions.map((question) => question.order)).toEqual(Array.from({ length: 21 }, (_, index) => index + 1));
    expect(questions.reduce((sum, question) => sum + question.score, 0)).toBe(100);
    expect(questions.at(-1)).toMatchObject({ id: "coding-01", type: "CODING_SUBMISSION", order: 21, score: 25 });
  });

  it("所有题目按单选、多选、判断、主观、AI 应用搭建题连续分组", async () => {
    const questions = sortExamQuestions(await prisma.question.findMany({ where: { enabled: true } }));
    const groups = questions.map((question) => examPartForType(question.type).id);
    expect(groups).toEqual([
      ...Array(10).fill("SINGLE_CHOICE"),
      ...Array(4).fill("MULTIPLE_CHOICE"),
      ...Array(3).fill("TRUE_FALSE"),
      ...Array(3).fill("SUBJECTIVE"),
      "AI_BUILD",
    ]);
    const summary = questions.reduce<Record<string, { count: number; score: number }>>((result, question) => {
      const id = examPartForType(question.type).id;
      result[id] ??= { count: 0, score: 0 };
      result[id].count += 1;
      result[id].score += question.score;
      return result;
    }, {});
    expect(summary).toEqual({
      SINGLE_CHOICE: { count: 10, score: 15 },
      MULTIPLE_CHOICE: { count: 4, score: 6 },
      TRUE_FALSE: { count: 3, score: 4 },
      SUBJECTIVE: { count: 3, score: 50 },
      AI_BUILD: { count: 1, score: 25 },
    });
  });

  it("排序迁移只更新 Question.order，不改题目 ID 或答案表", () => {
    const migration = readFileSync("prisma/migrations/202607210001_reorder_questions_by_type/migration.sql", "utf8");
    expect(migration).toMatch(/UPDATE "Question"/);
    expect(migration).toMatch(/SET "order"/);
    expect(migration).not.toMatch(/DELETE|INSERT|UPDATE "Answer"/i);
  });

  it("候选人题目接口保持相同顺序且不返回能力模块或评分数据", async () => {
    const questions = await publicQuestions();
    expect(questions[0]).toMatchObject({ id: "basic-03", order: 1 });
    expect(questions.at(-1)).toMatchObject({ id: "coding-01", order: 21 });
    expect(questions.every((question) => !("section" in question) && !("correctAnswer" in question) && !("rubric" in question))).toBe(true);
  });
});
