import { z } from "zod";
import { PHONE_LAST4_EMPTY_ERROR, PHONE_LAST4_FORMAT_ERROR, PHONE_LAST4_PATTERN } from "@/lib/phone-last4";

export const preflightExamSchema = z.object({
  name: z.string().trim().min(2).max(50),
  position: z.string().trim().min(2).max(80),
  phoneLast4: z.string().min(1, PHONE_LAST4_EMPTY_ERROR).regex(PHONE_LAST4_PATTERN, PHONE_LAST4_FORMAT_ERROR),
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
