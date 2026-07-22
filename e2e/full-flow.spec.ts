import { test, expect } from "@playwright/test";

test("候选人完整提交后，管理员查看并评分，系统计算总分", async ({ page, request }) => {
  const health = await request.get("/api/health");
  expect(health.ok()).toBeTruthy();
  expect(await health.json()).toMatchObject({ status: "ok", database: "ok", storage: "local" });
  const protectedDownload = await request.get("/api/admin/files/not-found");
  expect(protectedDownload.status()).toBe(401);

  const phoneLast4 = "2468";
  const unfinishedPhoneLast4 = "1357";
  const unfinished = await request.post("/api/exam/start", { data: {
    name: "未提交候选人", position: "产品运营", phoneLast4: unfinishedPhoneLast4,
    examCode: "AI2026", aiTools: ["Codex"], aiExperience: "半年以内",
    usedCodingAI: false, declaration: true, continuousConfirmed: true,
  } });
  expect(unfinished.ok()).toBeTruthy();
  let startRequestCount = 0;
  await page.route("**/api/exam/start", async (route) => {
    startRequestCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 250));
    await route.continue();
  });
  await page.goto("/");
  await expect(page).toHaveTitle("AI 使用能力测试");
  await expect(page.getByRole("heading", { name: "AI 使用能力测试" })).toBeVisible();
  await expect(page.getByText("60 分钟", { exact: true })).toBeVisible();
  await expect(page.getByText("24 题", { exact: true })).toBeVisible();
  await expect(page.getByText(/考试开始后计时不可暂停。关闭页面/)).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /考试开始后计时不可暂停/ })).toHaveCount(0);
  await page.getByRole("button", { name: "开始考试" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("请输入手机号后四位", { exact: true })).toBeVisible();
  await page.getByLabel("姓名 *").fill("端到端候选人");
  await page.getByLabel("应聘岗位 *").fill("产品运营");
  await page.getByLabel("手机号后四位 *").fill("12A三");
  await expect(page.getByLabel("手机号后四位 *")).toHaveValue("12");
  await page.getByRole("button", { name: "开始考试" }).click();
  await expect(page.getByText("手机号后四位必须为4位数字", { exact: true })).toBeVisible();
  await page.getByLabel("手机号后四位 *").fill("12345");
  await expect(page.getByLabel("手机号后四位 *")).toHaveValue("1234");
  await page.getByLabel("手机号后四位 *").fill(phoneLast4);
  await page.getByLabel("考试码 *").fill("AI2026");
  await page.getByLabel("AI 使用时长 *").selectOption({ label: "1—2 年" });
  await page.getByText("Codex", { exact: true }).click();
  await page.getByText(/我确认本次考试不会/).click();
  await page.getByRole("button", { name: "开始考试" }).click();
  await expect(page.getByRole("heading", { name: "考试开始确认" })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("考试时长为 60 分钟");
  await expect(page.getByRole("dialog")).toContainText("考试期间不可暂停");
  expect(startRequestCount).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(startRequestCount).toBe(0);
  await page.getByRole("button", { name: "开始考试" }).click();
  await page.getByRole("button", { name: "返回检查" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(startRequestCount).toBe(0);
  await page.getByRole("button", { name: "开始考试" }).click();
  const confirmStart = page.getByRole("button", { name: "确认开始考试" });
  await confirmStart.click();
  await expect(page.getByRole("button", { name: "正在进入考试……" })).toBeDisabled();

  await expect(page).toHaveURL(/\/exam/);
  expect(startRequestCount).toBe(1);
  await expect(page.getByText("剩余", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "第 1 题 · 单选题" })).toBeVisible();
  await expect(page.getByText("第一部分", { exact: false })).toHaveCount(0);
  await expect(page.getByText("联网核验", { exact: true })).toHaveCount(0);
  await expect(page.locator('input[type="radio"]')).toHaveCount(4);
  await page.getByText("今天发布的行业政策", { exact: true }).click();
  await expect(page.getByText(/已保存 \d{2}:\d{2}/)).toBeVisible();
  const originalSession = await page.evaluate(async () => {
    const response = await fetch("/api/exam/session");
    return response.json();
  });

  page.once("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  await page.getByLabel("姓名 *").fill("端到端候选人");
  await page.getByLabel("应聘岗位 *").fill("产品运营");
  await page.getByLabel("手机号后四位 *").fill(phoneLast4);
  await page.getByLabel("考试码 *").fill("AI2026");
  await page.getByLabel("AI 使用时长 *").selectOption({ label: "1—2 年" });
  await page.getByText("Codex", { exact: true }).click();
  await page.getByText(/我确认本次考试不会/).click();
  await page.getByRole("button", { name: "开始考试" }).click();
  await expect(page.getByRole("heading", { name: "继续上次考试" })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("考试计时没有暂停");
  expect(startRequestCount).toBe(1);
  await page.getByRole("button", { name: "继续考试" }).click();
  await expect(page).toHaveURL(/\/exam/);
  expect(startRequestCount).toBe(2);
  const resumedSession = await page.evaluate(async () => {
    const response = await fetch("/api/exam/session");
    return response.json();
  });
  expect(resumedSession.candidate.startedAt).toBe(originalSession.candidate.startedAt);
  expect(resumedSession.timing.deadlineAt).toBe(originalSession.timing.deadlineAt);
  expect(resumedSession.candidate.answers).toEqual(expect.arrayContaining([
    expect.objectContaining({ questionId: "basic-03", value: "今天发布的行业政策" }),
  ]));

  await page.getByRole("button", { name: "第11题" }).click();
  await expect(page.getByRole("heading", { name: "第 11 题 · 多选题" })).toBeVisible();
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(4);
  await page.getByText("整理会议纪要", { exact: true }).click();
  await page.getByText("生成邮件初稿", { exact: true }).click();
  await page.getByText("归纳公开资料", { exact: true }).click();
  await expect(page.getByText(/已保存 \d{2}:\d{2}/)).toBeVisible();

  await page.getByRole("button", { name: "第16题" }).click();
  await expect(page.getByRole("heading", { name: "第 16 题 · 判断题" })).toBeVisible();
  await page.getByText("错误", { exact: true }).click();

  await page.getByRole("button", { name: "第21题" }).click();
  await expect(page.getByRole("heading", { name: "第 21 题 · 主观题" })).toBeVisible();
  await page.getByPlaceholder(/请按题目要求完整作答/).fill("会议纪要：客户使用频率下降；新员工不会操作。需求：希望下周三下午培训。待确认：人数、培训时间、故障原因、修复时间。邮件：您好，我们将先准备材料，并与您确认人数和确切时间。AI 用于整理初稿；我人工删除了未经确认的承诺，并逐条核对原文。第一次结果擅自补充了人数。");
  await page.getByRole("button", { name: "第22题" }).click();
  await page.getByPlaceholder(/请按题目要求完整作答/).fill("不可靠信息：已确认培训、30人、网络原因、本周五修复。前两项属于过度推断，原因是事实错误，修复时间是未经确认的承诺。对外版本应改为客户希望下周三下午培训，人数待确认；技术团队仍在定位问题，修复时间待评估。向客户确认时间和人数，向技术团队确认原因和排期。以后逐条对照来源并标记待确认项。");
  await page.getByRole("button", { name: "第23题" }).click();
  await page.getByPlaceholder(/请按题目要求完整作答/).fill("立即停止外发，删除上传内容，报告主管与安全团队，并立即轮换 Token；通知客户数据负责人评估影响。以后先脱敏，使用企业批准工具，最小权限处理，并在对外发送前人工复核。");
  await page.getByRole("button", { name: "第24题" }).click();
  await expect(page.getByRole("heading", { name: "第 24 题 · AI 应用" })).toBeVisible();
  await expect(page.getByText("AI 应用搭建题", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Vibe Coding", { exact: true })).toHaveCount(0);
  await page.getByPlaceholder("https://…（没有可留空）").fill("https://example.invalid/demo");
  await page.getByLabel("使用的 AI 编程工具").fill("Codex");
  await page.getByLabel("README / 使用说明与测试方法").fill("打开在线链接；新增、编辑、删除反馈并导出 CSV，使用空输入验证异常处理。");
  await expect(page.getByText("AI 生成了哪些部分", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "提交试卷" }).click();
  await expect(page.getByRole("heading", { name: "确认提交试卷" })).toBeVisible();
  const submitResponse = page.waitForResponse((response) => response.url().endsWith("/api/exam/submit") && response.request().method() === "POST", { timeout: 30_000 });
  await page.getByRole("button", { name: "确认提交" }).click();
  expect((await submitResponse).ok()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "考试已提交" })).toBeVisible({ timeout: 15_000 });

  await page.goto("/admin");
  await page.getByLabel("管理员密码").fill("E2E-Admin-Password!");
  await page.getByRole("button", { name: "登录后台" }).click();
  await expect(page.getByRole("heading", { name: "数据看板" })).toBeVisible();
  await expect(page.getByText("已评分答卷模块均分", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/未提交|异常记录/, { exact: true })).toHaveCount(0);
  await expect(page.getByText("未完成", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "候选人" }).click();
  await page.getByPlaceholder("搜索姓名/手机号后四位").fill(unfinishedPhoneLast4);
  await expect(page.getByText("暂无匹配记录", { exact: true })).toBeVisible();
  await page.getByPlaceholder("搜索姓名/手机号后四位").fill(phoneLast4);
  const candidateRow = page.getByRole("row").filter({ hasText: phoneLast4 });
  await expect(candidateRow.getByText(phoneLast4, { exact: true })).toBeVisible();
  await expect(candidateRow.getByText("0/4", { exact: true })).toBeVisible();
  await expect(candidateRow.getByText("待评分", { exact: true })).toBeVisible();
  await expect(candidateRow.getByText("待人工评分", { exact: true })).toBeVisible();
  await candidateRow.getByRole("button", { name: "查看与评分" }).click();
  await expect(page.getByRole("heading", { name: "候选人答卷详情" })).toBeVisible();
  await expect(page.getByLabel("人工题评分导航")).toContainText("第 21 题 · 未评分");
  await expect(page.getByText("客观题（20 题，按题号排列）", { exact: true })).toBeVisible();
  await expect(page.getByText("第 1 题 · 单选题", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("第 24 题 · AI 应用", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("人工评分任务", { exact: true })).toHaveCount(0);
  await expect(page.getByText("评语", { exact: true })).toHaveCount(0);
  await expect(page.getByText("风险标签", { exact: false })).toHaveCount(0);
  await expect(page.getByText("面试复盘记录", { exact: true })).toHaveCount(0);
  const manualQuestionOrder = await page.locator("article[id^='question-']").filter({ has: page.locator("form") }).evaluateAll((items) => items.map((item) => item.id));
  expect(manualQuestionOrder).toEqual(["question-21", "question-22", "question-23", "question-24"]);
  const candidateId = await page.evaluate(async (value) => {
    const response = await fetch(`/api/admin/candidates?search=${encodeURIComponent(value)}`);
    const payload = await response.json();
    return payload.candidates[0].id as string;
  }, phoneLast4);
  const invalidGrade = await page.evaluate(async ({ candidateId: target }) => {
    const response = await fetch(`/api/admin/candidates/${target}/grade`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionId: "office-01", breakdown: { information: 3 } }) });
    return { status: response.status, body: await response.json() };
  }, { candidateId });
  expect(invalidGrade.status).toBe(400);
  expect(invalidGrade.body.error).toContain("0—2 分之间");

  const officeForm = page.locator("#grade-office-01");
  await officeForm.getByLabel("信息完整性（满分2分）").fill("2");
  const firstGradeRequest = page.waitForRequest((request) => request.url().endsWith(`/api/admin/candidates/${candidateId}/grade`) && request.method() === "PUT");
  await officeForm.getByRole("button", { name: "保存本题评分" }).click();
  const firstGradeBody = (await firstGradeRequest).postDataJSON();
  expect(firstGradeBody).toEqual({ questionId: "office-01", breakdown: expect.any(Object) });
  expect(firstGradeBody).not.toHaveProperty("comment");
  expect(firstGradeBody).not.toHaveProperty("riskTags");
  expect(firstGradeBody).not.toHaveProperty("reviewNotes");
  await expect(officeForm.getByRole("status")).toHaveText("已保存");
  await expect(page.getByText(/人工评分 0\/4/)).toBeVisible();

  const modules = [
    ["#grade-office-01", [["信息完整性（满分2分）", "2"], ["事实与待确认信息区分（满分2分）", "2"], ["输出可用性（满分2分）", "2"], ["人工修改情况（满分2分）", "2"], ["验证过程（满分2分）", "2"]]],
    ["#grade-verify-01", [["发现错误数量（满分3分）", "3"], ["问题分类准确性（满分2分）", "2"], ["修正结果质量（满分3分）", "3"], ["核验和确认方法（满分2分）", "2"]]],
    ["#grade-safety-06", [["风险识别（满分4分）", "4"], ["处置与通知（满分3分）", "3"], ["预防措施（满分3分）", "3"]]],
    ["#grade-coding-01", [["作品可以正常打开或运行（满分6分）", "6"], ["核心功能完成情况（满分10分）", "10"], ["异常输入和基本数据处理（满分4分）", "4"], ["页面结构与操作体验（满分4分）", "4"], ["README、使用说明和测试方法（满分4分）", "4"], ["安全性（满分2分）", "2"]]],
  ] as const;
  for (const [selector, criteria] of modules) {
    const form = page.locator(selector);
    for (const [label, score] of criteria) await form.getByLabel(label).fill(score);
    await form.getByRole("button", { name: "保存本题评分" }).click();
    await expect(form.getByRole("status")).toHaveText("已保存");
  }
  await expect(page.getByText(/人工评分 4\/4/)).toBeVisible();
  await expect(page.getByText(/最终总分 66/)).toBeVisible();
  await expect(page.getByLabel("人工题评分导航").getByText("第 24 题 · 已评分", { exact: true })).toBeVisible();

  const revisedOffice = page.locator("#grade-office-01");
  await revisedOffice.getByLabel("信息完整性（满分2分）").fill("1");
  await revisedOffice.getByRole("button", { name: "保存本题评分" }).click();
  await expect(page.getByText(/最终总分 65/)).toBeVisible();

  const csvResponse = await page.request.get("/api/admin/candidates?format=csv");
  expect(csvResponse.ok()).toBeTruthy();
  const csv = await csvResponse.text();
  expect(csv).toContain("第21题得分（AI协助办公）");
  expect(csv).not.toContain("评语");
  expect(csv).not.toContain("风险标签");
  expect(csv).not.toContain("面试复盘");
});
