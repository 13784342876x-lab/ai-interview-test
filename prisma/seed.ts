import { PrismaClient, QuestionType, Section } from "@prisma/client";
import { pathToFileURL } from "node:url";


const officeContext = `虚构客户会议原始记录：\n客户成功经理李明反馈，近两个月该客户的平台使用频率有所下降。客户表示最近有一批新员工入职，不熟悉系统操作，希望我们安排一次培训，倾向下周三下午。具体参加人数还需要客户内部统计。培训前需要准备操作手册和演示材料。客户同时提到报表导出速度较慢，技术团队已收到反馈，但目前尚未定位具体原因，也没有确定修复时间。`;
const verifyContext = `AI 生成内容：\n“客户已经确认于下周三下午参加培训，预计参加人数为 30 人。报表导出缓慢是由于客户网络不稳定造成的，技术团队将在本周五前完成修复。”\n\n原始材料仅说明：客户希望下周三下午培训；人数尚未确认；故障原因尚未定位；没有明确修复时间。`;

type SeedQuestion = {
  id: string; section: Section; type: QuestionType; title: string; prompt: string;
  options?: string[]; answer?: string | string[] | boolean; score: number; order: number;
  context?: string; rubric?: string;
};

const questions: SeedQuestion[] = [
  { id: "basic-03", section: "BASICS", type: "SINGLE", title: "联网核验", prompt: "下列哪类信息最需要联网或查阅权威来源核验？", options: ["固定格式改写", "今天发布的行业政策", "将三句话压缩为一句", "调整邮件语气"], answer: "今天发布的行业政策", score: 2, order: 1 },
  { id: "basic-04", section: "BASICS", type: "SINGLE", title: "长文档处理", prompt: "需要让 AI 分析一份很长的文档时，较稳妥的做法是？", options: ["直接要求猜结论", "分段提供并要求引用原文位置", "只发送标题", "忽略上下文限制"], answer: "分段提供并要求引用原文位置", score: 2, order: 2 },
  { id: "basic-05", section: "BASICS", type: "SCENARIO_CHOICE", title: "聊天工具选择", prompt: "你要快速润色一封不含敏感信息的日常邮件，优先选择？", options: ["普通 AI 聊天工具", "数据库管理器", "AI 编程代理", "视频剪辑工具"], answer: "普通 AI 聊天工具", score: 2, order: 3 },
  { id: "basic-06", section: "BASICS", type: "SCENARIO_CHOICE", title: "编程工具选择", prompt: "你需要在现有代码仓库中跨多个文件定位并修复问题，优先考虑？", options: ["Codex、Cursor 或 Claude Code", "只用搜索引擎截图", "普通计算器", "演示文稿工具"], answer: "Codex、Cursor 或 Claude Code", score: 2, order: 4 },
  { id: "basic-07", section: "BASICS", type: "SINGLE", title: "重复任务优化", prompt: "每周都要用相同步骤整理同类数据，较好的改进是？", options: ["每次从零描述", "建立模板、工作流或 Skill", "完全停止复核", "把密码写进提示词"], answer: "建立模板、工作流或 Skill", score: 2, order: 5 },
  { id: "basic-10", section: "BASICS", type: "SINGLE", title: "事实核验", prompt: "AI 给出一个带具体数字的市场结论，但没有来源。第一步应该？", options: ["直接对外发布", "要求来源并交叉核验", "把数字改得更大", "删除所有数字后宣称准确"], answer: "要求来源并交叉核验", score: 2, order: 6 },
  { id: "basic-12", section: "BASICS", type: "SCENARIO_CHOICE", title: "工具组合", prompt: "要把访谈记录整理成可执行计划，最合理的流程是？", options: ["AI 提取要点→人工核对原文→明确负责人和时间", "AI 一次生成→直接承诺客户", "只让 AI 猜负责人", "删除未确认项"], answer: "AI 提取要点→人工核对原文→明确负责人和时间", score: 2, order: 7 },
  { id: "safety-01", section: "SAFETY", type: "SINGLE", title: "客户个人信息", prompt: "准备使用公共 AI 整理包含真实客户姓名和电话的记录，正确做法是？", options: ["直接上传", "先脱敏或改用企业批准的受控工具", "只删掉一个数字", "让 AI 承诺保密即可"], answer: "先脱敏或改用企业批准的受控工具", score: 2, order: 8 },
  { id: "safety-03", section: "SAFETY", type: "SINGLE", title: "客户故障日志", prompt: "客户故障日志可能包含用户标识和内部地址，分析前应？", options: ["进行脱敏并遵守企业工具和数据规定", "随意上传", "发到个人群聊", "关闭日志审计"], answer: "进行脱敏并遵守企业工具和数据规定", score: 2, order: 9 },
  { id: "safety-04", section: "SAFETY", type: "SINGLE", title: "误上传处理", prompt: "发现误把敏感信息上传到公共 AI 后，首要做法是？", options: ["立即停止操作并按制度报告、撤回或删除、轮换泄露凭证", "假装没发生", "继续追问", "只清浏览器历史"], answer: "立即停止操作并按制度报告、撤回或删除、轮换泄露凭证", score: 2, order: 10 },
  { id: "basic-01", section: "BASICS", type: "MULTIPLE", title: "适合 AI 协助的任务", prompt: "以下哪些任务通常适合让 AI 提供初稿或辅助？", options: ["整理会议纪要", "生成邮件初稿", "在无人复核时批准大额合同", "归纳公开资料"], answer: ["整理会议纪要", "生成邮件初稿", "归纳公开资料"], score: 2, order: 11 },
  { id: "basic-09", section: "BASICS", type: "MULTIPLE", title: "工具评估因素", prompt: "选择 AI 工具时应综合考虑哪些因素？", options: ["任务类型", "数据敏感度", "是否需要访问代码仓库", "只看广告热度"], answer: ["任务类型", "数据敏感度", "是否需要访问代码仓库"], score: 2, order: 12 },
  { id: "basic-11", section: "BASICS", type: "MULTIPLE", title: "高质量协作", prompt: "哪些做法有助于提高 AI 协作结果质量？", options: ["说明目标和受众", "提供必要上下文", "定义输出格式", "不看结果直接发送"], answer: ["说明目标和受众", "提供必要上下文", "定义输出格式"], score: 2, order: 13 },
  { id: "safety-02", section: "SAFETY", type: "MULTIPLE", title: "严禁上传的信息", prompt: "哪些内容不应上传到未经企业批准的公共 AI 工具？", options: ["账号密码、API Key、Token", "未公开产品规划", "合同金额和内部系统地址", "已公开官网介绍"], answer: ["账号密码、API Key、Token", "未公开产品规划", "合同金额和内部系统地址"], score: 2, order: 14 },
  { id: "verify-multiple-01", section: "VERIFICATION", type: "MULTIPLE", title: "结果可靠性验证", prompt: "使用 AI 完成工作任务后，以下哪些做法有助于验证结果的可靠性？", options: ["与原始材料逐项核对", "检查引用的数据和来源", "使用测试数据验证关键结果", "因为文字表达流畅，所以直接采用", "对关键结论进行人工复核"], answer: ["与原始材料逐项核对", "检查引用的数据和来源", "使用测试数据验证关键结果", "对关键结论进行人工复核"], score: 2, order: 15 },
  { id: "basic-02", section: "BASICS", type: "TRUE_FALSE", title: "AI 输出可靠性", prompt: "只要 AI 表达得很确定，输出内容就一定正确。", options: ["正确", "错误"], answer: "错误", score: 2, order: 16 },
  { id: "basic-08", section: "BASICS", type: "TRUE_FALSE", title: "最终决策", prompt: "AI 可以替代员工承担最终业务决策与责任。", options: ["正确", "错误"], answer: "错误", score: 2, order: 17 },
  { id: "safety-05", section: "SAFETY", type: "TRUE_FALSE", title: "对外复核", prompt: "AI 生成的内容对外发送前仍需人工复核事实、权限和敏感信息。", options: ["正确", "错误"], answer: "正确", score: 2, order: 18 },
  { id: "safety-07", section: "SAFETY", type: "TRUE_FALSE", title: "部分打码与公共 AI", prompt: "只要对敏感信息进行部分打码，就可以将材料上传到任意公共 AI 工具。", options: ["正确", "错误"], answer: "错误", score: 2, order: 19 },
  { id: "coding-judge-01", section: "CODING", type: "TRUE_FALSE", title: "代码运行与质量", prompt: "AI 生成的代码能够正常运行，并不代表代码不存在安全、性能或维护问题。", options: ["正确", "错误"], answer: "正确", score: 2, order: 20 },
  { id: "office-01", section: "OFFICE", type: "LONG_TEXT", title: "AI 协助办公实操", prompt: "借助任意 AI 工具，提交结构化会议纪要（客户现状、客户需求、待办事项、负责人建议、时间节点、尚未确认的信息）和一封客户跟进邮件；并说明使用了哪些 AI 工具、AI 帮助了什么、人工修改了什么、如何验证、AI 第一次结果有什么问题。", context: officeContext, score: 10, order: 21, rubric: "信息完整性2；事实与待确认信息区分2；输出可用性2；人工修改2；验证过程2。" },
  { id: "verify-01", section: "VERIFICATION", type: "LONG_TEXT", title: "AI 结果核验与修正", prompt: "找出所有不可靠信息，并按事实错误、过度推断、未经确认的承诺分类；修改成可对外发送的版本；说明向谁确认哪些信息，以及如何避免类似问题。", context: verifyContext, score: 10, order: 22, rubric: "发现错误3；分类准确2；修正质量3；核验和确认方法2。" },
  { id: "safety-06", section: "SAFETY", type: "LONG_TEXT", title: "安全合规情景分析", prompt: "同事把包含客户姓名、手机号、合同金额和一段带 Token 的故障日志上传到了公共 AI，并准备把 AI 的诊断直接发给客户。请说明风险、立即处置步骤、需要通知的角色，以及以后如何预防。", score: 10, order: 23, rubric: "风险识别4；处置与通知3；预防措施3。" },
  { id: "coding-01", section: "CODING", type: "CODING_SUBMISSION", title: "客户反馈整理器", prompt: "借助任意 AI 编程或应用搭建工具制作“客户反馈整理器”：提供多行文本输入，支持新增、编辑、删除客户反馈，以表格展示反馈内容、问题分类、优先级和处理状态，并支持导出 CSV、处理空输入。提交在线网页或 Git 仓库链接，或上传作品附件；同时填写使用的 AI 编程工具，以及 README / 使用说明与测试方法。", context: "支持 ZIP、HTML、PDF、PNG、JPG；单个文件不超过 4MB。上传的代码和文件不会被系统执行。", score: 30, order: 24, rubric: "作品可打开或运行6；核心功能10；异常输入和基本数据处理4；页面结构与操作体验4；README、使用说明和测试方法4；安全性2。" },
];

export async function seedQuestions(prisma: PrismaClient) {
  for (const q of questions) {
    const data = {
      section: q.section,
      type: q.type,
      title: q.title,
      prompt: q.prompt,
      context: q.context ?? null,
      options: q.options ? JSON.stringify(q.options) : null,
      correctAnswer: q.answer === undefined ? null : JSON.stringify(q.answer),
      score: q.score,
      rubric: q.rubric ?? null,
      order: q.order,
    };
    await prisma.question.upsert({ where: { id: q.id }, update: data, create: { id: q.id, ...data, enabled: true } });
  }
  console.log(`已初始化 ${questions.length} 道示例题。`);
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedQuestions(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch(() => {
    console.error("题库初始化失败，请检查数据库连接和迁移状态。");
    process.exitCode = 1;
  });
}
