import { z } from "zod";

export const preflightExamSchema = z.object({
  name: z.string().trim().min(2).max(50),
  position: z.string().trim().min(2).max(80),
  identifier: z.string().trim().min(4).max(30).regex(/^[\w\-\u4e00-\u9fa5]+$/),
  aiTools: z.array(z.string().trim().min(1).max(40)).min(1).max(15),
  aiExperience: z.string().trim().min(1).max(30),
  usedCodingAI: z.boolean(),
  declaration: z.literal(true),
  examCode: z.string().trim().min(4).max(30),
});

export const startExamSchema = preflightExamSchema.extend({
  continuousConfirmed: z.literal(true),
});

export const saveAnswerSchema = z.object({
  questionId: z.string().min(1),
  value: z.unknown(),
});

export function safeText(value: unknown, max = 20000) {
  return String(value ?? "").replace(/\u0000/g, "").slice(0, max);
}
