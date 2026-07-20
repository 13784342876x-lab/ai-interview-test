import { test, expect } from "@playwright/test";

test("候选人完整提交后，管理员查看并评分，系统计算总分", async ({ page }) => {
  const identifier = `E2E-${Date.now()}`;
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "面试者 AI 使用能力测试" })).toBeVisible();
  await page.getByLabel("姓名 *").fill("端到端候选人");
  await page.getByLabel("应聘岗位 *").fill("产品运营");
  await page.getByLabel("手机号后四位 / 候选人编号 *").fill(identifier);
  await page.getByLabel("考试码 *").fill("AI2026");
  await page.getByLabel("AI 使用时长 *").selectOption({ label: "1—2 年" });
  await page.getByText("Codex", { exact: true }).click();
  await page.getByText(/我确认本次考试不会/).click();
  await page.getByRole("button", { name: "开始考试" }).click();

  await expect(page).toHaveURL(/\/exam/);
  await expect(page.getByText("剩余", { exact: false })).toBeVisible();
  await page.getByText("整理会议纪要", { exact: true }).click();
  await page.getByText("生成邮件初稿", { exact: true }).click();
  await page.getByText("归纳公开资料", { exact: true }).click();
  await expect(page.getByText(/已保存 \d{2}:\d{2}/)).toBeVisible();

  await page.getByRole("button", { name: "第13题" }).click();
  await page.getByPlaceholder(/请按题目要求完整作答/).fill("会议纪要：客户使用频率下降；新员工不会操作。需求：希望下周三下午培训。待确认：人数、培训时间、故障原因、修复时间。邮件：您好，我们将先准备材料，并与您确认人数和确切时间。AI 用于整理初稿；我人工删除了未经确认的承诺，并逐条核对原文。第一次结果擅自补充了人数。");
  await page.getByRole("button", { name: "第14题" }).click();
  await page.getByPlaceholder(/请按题目要求完整作答/).fill("不可靠信息：已确认培训、30人、网络原因、本周五修复。前两项属于过度推断，原因是事实错误，修复时间是未经确认的承诺。对外版本应改为客户希望下周三下午培训，人数待确认；技术团队仍在定位问题，修复时间待评估。向客户确认时间和人数，向技术团队确认原因和排期。以后逐条对照来源并标记待确认项。");
  await page.getByRole("button", { name: "第15题" }).click();
  await page.getByPlaceholder("https://…（没有可留空）").fill("https://example.invalid/demo");
  await page.locator("textarea").first().fill("Codex");
  await page.getByRole("button", { name: "第21题" }).click();
  await page.getByPlaceholder(/请按题目要求完整作答/).fill("立即停止外发，删除上传内容，报告主管与安全团队，并立即轮换 Token；通知客户数据负责人评估影响。以后先脱敏，使用企业批准工具，最小权限处理，并在对外发送前人工复核。");

  await page.getByRole("button", { name: "提交试卷" }).click();
  await expect(page.getByRole("heading", { name: "确认提交试卷" })).toBeVisible();
  await page.getByRole("button", { name: "确认提交" }).click();
  await expect(page.getByRole("heading", { name: "考试已提交" })).toBeVisible();

  await page.goto("/admin");
  await page.getByLabel("管理员密码").fill("E2E-Admin-Password!");
  await page.getByRole("button", { name: "登录后台" }).click();
  await expect(page.getByRole("heading", { name: "数据看板" })).toBeVisible();
  await page.getByRole("button", { name: "候选人" }).click();
  await page.getByPlaceholder("搜索姓名/编号").fill(identifier);
  await expect(page.getByText(identifier, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "查看答卷" }).click();
  await expect(page.getByRole("heading", { name: "候选人答卷详情" })).toBeVisible();

  for (const [module, score] of [["办公实操","25"],["结果核验","20"],["Vibe Coding","25"],["安全合规","5"]]) {
    const form = page.locator("form").filter({ hasText: module }).last();
    await form.getByRole("spinbutton").fill(score);
    await form.getByRole("button", { name: "保存本模块评分" }).click();
    await expect(page.getByText("评分已保存，总分已更新")).toBeVisible();
  }
  await expect(page.getByText(/总分 76/)).toBeVisible();
});
