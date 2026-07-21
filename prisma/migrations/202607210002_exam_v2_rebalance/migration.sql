-- Preserve every existing attempt as the legacy 21-question exam. New attempts
-- explicitly opt into v2 in the application service.
ALTER TABLE "Candidate" ADD COLUMN "examVersion" TEXT NOT NULL DEFAULT 'v1';

-- Add the three v2 questions without replacing any existing question IDs.
INSERT OR IGNORE INTO "Question" (
  "id", "section", "type", "title", "prompt", "context", "options",
  "correctAnswer", "score", "rubric", "order", "enabled", "createdAt", "updatedAt"
) VALUES
  (
    'verify-multiple-01', 'VERIFICATION', 'MULTIPLE', '结果可靠性验证',
    '使用 AI 完成工作任务后，以下哪些做法有助于验证结果的可靠性？', NULL,
    '["与原始材料逐项核对","检查引用的数据和来源","使用测试数据验证关键结果","因为文字表达流畅，所以直接采用","对关键结论进行人工复核"]',
    '["与原始材料逐项核对","检查引用的数据和来源","使用测试数据验证关键结果","对关键结论进行人工复核"]',
    2, NULL, 15, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'safety-07', 'SAFETY', 'TRUE_FALSE', '部分打码与公共 AI',
    '只要对敏感信息进行部分打码，就可以将材料上传到任意公共 AI 工具。', NULL,
    '["正确","错误"]', '"错误"', 2, NULL, 19, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'coding-judge-01', 'CODING', 'TRUE_FALSE', '代码运行与质量',
    'AI 生成的代码能够正常运行，并不代表代码不存在安全、性能或维护问题。', NULL,
    '["正确","错误"]', '"正确"', 2, NULL, 20, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  );

-- Rebalance and reorder the current fixed exam in place. Answer relations and
-- previously stored answer scores remain untouched.
UPDATE "Question"
SET
  "order" = CASE "id"
    WHEN 'basic-03' THEN 1 WHEN 'basic-04' THEN 2 WHEN 'basic-05' THEN 3
    WHEN 'basic-06' THEN 4 WHEN 'basic-07' THEN 5 WHEN 'basic-10' THEN 6
    WHEN 'basic-12' THEN 7 WHEN 'safety-01' THEN 8 WHEN 'safety-03' THEN 9
    WHEN 'safety-04' THEN 10 WHEN 'basic-01' THEN 11 WHEN 'basic-09' THEN 12
    WHEN 'basic-11' THEN 13 WHEN 'safety-02' THEN 14 WHEN 'verify-multiple-01' THEN 15
    WHEN 'basic-02' THEN 16 WHEN 'basic-08' THEN 17 WHEN 'safety-05' THEN 18
    WHEN 'safety-07' THEN 19 WHEN 'coding-judge-01' THEN 20
    WHEN 'office-01' THEN 21 WHEN 'verify-01' THEN 22 WHEN 'safety-06' THEN 23
    WHEN 'coding-01' THEN 24 ELSE "order" END,
  "score" = CASE
    WHEN "id" IN (
      'basic-03','basic-04','basic-05','basic-06','basic-07','basic-10','basic-12',
      'safety-01','safety-03','safety-04','basic-01','basic-09','basic-11','safety-02',
      'verify-multiple-01','basic-02','basic-08','safety-05','safety-07','coding-judge-01'
    ) THEN 2
    WHEN "id" IN ('office-01','verify-01','safety-06') THEN 10
    WHEN "id" = 'coding-01' THEN 30
    ELSE "score" END,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" IN (
  'basic-03','basic-04','basic-05','basic-06','basic-07','basic-10','basic-12',
  'safety-01','safety-03','safety-04','basic-01','basic-09','basic-11','safety-02',
  'verify-multiple-01','basic-02','basic-08','safety-05','safety-07','coding-judge-01',
  'office-01','verify-01','safety-06','coding-01'
);

UPDATE "Question" SET
  "prompt" = '借助任意 AI 编程或应用搭建工具制作“客户反馈整理器”：提供多行文本输入，支持新增、编辑、删除客户反馈，以表格展示反馈内容、问题分类、优先级和处理状态，并支持导出 CSV、处理空输入。提交在线网页或 Git 仓库链接，或上传作品附件；同时填写使用的 AI 编程工具，以及 README / 使用说明与测试方法。',
  "context" = '支持 ZIP、HTML、PDF、PNG、JPG；单个文件不超过 20MB。上传的代码和文件不会被系统执行。',
  "rubric" = '作品可打开或运行6；核心功能10；异常输入和基本数据处理4；页面结构与操作体验4；README、使用说明和测试方法4；安全性2。',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'coding-01';

UPDATE "Question" SET "rubric" = '信息完整性2；事实与待确认信息区分2；输出可用性2；人工修改2；验证过程2。', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'office-01';
UPDATE "Question" SET "rubric" = '发现错误3；分类准确2；修正质量3；核验和确认方法2。', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'verify-01';
UPDATE "Question" SET "rubric" = '风险识别4；处置与通知3；预防措施3。', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'safety-06';
