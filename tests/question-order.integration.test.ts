import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { examPartForType, sortExamQuestions } from "@/lib/question-order";
import { publicQuestions } from "@/lib/exam-service";
import { questionIdsForVersion } from "@/lib/exam-version";

describe("固定试卷题型顺序", () => {
  it("数据库排序值连续、总分为 100，AI 应用为最后一题", async () => {
    const questions = sortExamQuestions(await prisma.question.findMany({ where: { enabled: true }, orderBy: { order: "asc" } }));
    expect(questions.map((question) => question.order)).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
    expect(questions.reduce((sum, question) => sum + question.score, 0)).toBe(100);
    expect(questions.at(-1)).toMatchObject({ id: "coding-01", type: "CODING_SUBMISSION", order: 24, score: 30 });
  });

  it("所有题目按单选、多选、判断、主观、AI 应用连续分组", async () => {
    const questions = sortExamQuestions(await prisma.question.findMany({ where: { enabled: true } }));
    const groups = questions.map((question) => examPartForType(question.type).id);
    expect(groups).toEqual([
      ...Array(10).fill("SINGLE_CHOICE"),
      ...Array(5).fill("MULTIPLE_CHOICE"),
      ...Array(5).fill("TRUE_FALSE"),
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
      SINGLE_CHOICE: { count: 10, score: 20 },
      MULTIPLE_CHOICE: { count: 5, score: 10 },
      TRUE_FALSE: { count: 5, score: 10 },
      SUBJECTIVE: { count: 3, score: 30 },
      AI_BUILD: { count: 1, score: 30 },
    });
  });

  it("排序迁移只更新 Question.order，不改题目 ID 或答案表", () => {
    const migration = readFileSync("prisma/migrations-sqlite-archive/202607210001_reorder_questions_by_type/migration.sql", "utf8");
    expect(migration).toMatch(/UPDATE "Question"/);
    expect(migration).toMatch(/SET "order"/);
    expect(migration).not.toMatch(/DELETE|INSERT|UPDATE "Answer"/i);
  });

  it("v2 迁移保留历史成绩和答案，只追加版本字段并原地更新题库", () => {
    const migration = readFileSync("prisma/migrations-sqlite-archive/202607210002_exam_v2_rebalance/migration.sql", "utf8");
    expect(migration).toContain('ADD COLUMN "examVersion"');
    expect(migration).toContain("INSERT OR IGNORE INTO \"Question\"");
    expect(migration).not.toMatch(/DELETE\s+FROM\s+"?(Candidate|Answer|Grade|Upload)"?/i);
    expect(migration).not.toMatch(/UPDATE\s+"?(Candidate|Answer|Grade|Upload)"?/i);
  });

  it("候选人题目接口保持相同顺序且不返回能力模块或评分数据", async () => {
    const questions = await publicQuestions();
    expect(questions[0]).toMatchObject({ id: "basic-03", order: 1 });
    expect(questions.at(-1)).toMatchObject({ id: "coding-01", order: 24 });
    expect(questions.every((question) => !("title" in question) && !("section" in question) && !("correctAnswer" in question) && !("rubric" in question))).toBe(true);
  });

  it("历史 v1 仍返回原 21 题、原顺序和原分值", async () => {
    const questions = await publicQuestions("v1");
    expect(questions).toHaveLength(21);
    expect(questions.reduce((sum, question) => sum + question.score, 0)).toBe(100);
    expect(questions.at(-1)).toMatchObject({ id: "coding-01", order: 21, score: 25 });
    expect(questions.some((question) => question.id === "verify-multiple-01")).toBe(false);
  });

  it("v2 人工评分题按第 21、22、23、24 题依次对应四个稳定模块", async () => {
    const questions = await prisma.question.findMany({
      where: { id: { in: [...questionIdsForVersion("v2")] }, correctAnswer: null },
      orderBy: { order: "asc" },
    });
    expect(questions.map((question) => [question.order, question.id, question.section, question.score])).toEqual([
      [21, "office-01", "OFFICE", 10],
      [22, "verify-01", "VERIFICATION", 10],
      [23, "safety-06", "SAFETY", 10],
      [24, "coding-01", "CODING", 30],
    ]);
  });
});
