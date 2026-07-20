import { describe, expect, it } from "vitest";
import { formatCountdown, isAnswered, remainingSeconds } from "@/lib/timer";

describe("倒计时和完成状态", () => {
  it("正确计算倒计时且不会出现负数", () => {
    const now = new Date("2026-07-20T08:00:00Z").getTime();
    expect(remainingSeconds("2026-07-20T09:15:00Z", now)).toBe(4500);
    expect(formatCountdown(4500)).toBe("01:15:00");
    expect(remainingSeconds("2026-07-20T07:00:00Z", now)).toBe(0);
  });
  it("识别文本、多选和结构化答案的完成状态", () => {
    expect(isAnswered("  ")).toBe(false);
    expect(isAnswered(["A"])).toBe(true);
    expect(isAnswered({ links: "", tests: "已测试" })).toBe(true);
  });
});
