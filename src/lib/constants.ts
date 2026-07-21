export const EXAM_DURATION_MINUTES = Number(process.env.NEXT_PUBLIC_EXAM_DURATION_MINUTES || 60);
export const EXAM_TOTAL_SCORE = 100;
export const SECTION_META = {
  BASICS: { name: "AI 基础理解与工具选择", maxScore: 24 },
  OFFICE: { name: "AI 协助办公实操", maxScore: 10 },
  VERIFICATION: { name: "AI 结果核验与修正", maxScore: 12 },
  CODING: { name: "AI 应用（Vibe Coding 实操）", maxScore: 32 },
  SAFETY: { name: "安全合规", maxScore: 22 },
} as const;

export const GRADE_MAX = { OFFICE: 10, VERIFICATION: 10, CODING: 30, SAFETY: 10 } as const;
export const ALLOWED_UPLOADS = {
  ".zip": ["application/zip", "application/x-zip-compressed"],
  ".html": ["text/html"],
  ".pdf": ["application/pdf"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
} as const;
export const MAX_UPLOAD_SIZE = 20 * 1024 * 1024;

export const OFFICE_CONTEXT = `虚构客户会议原始记录：\n客户成功经理李明反馈，近两个月该客户的平台使用频率有所下降。客户表示最近有一批新员工入职，不熟悉系统操作，希望我们安排一次培训，倾向下周三下午。具体参加人数还需要客户内部统计。培训前需要准备操作手册和演示材料。客户同时提到报表导出速度较慢，技术团队已收到反馈，但目前尚未定位具体原因，也没有确定修复时间。`;

export const VERIFY_CONTEXT = `AI 生成内容：\n“客户已经确认于下周三下午参加培训，预计参加人数为 30 人。报表导出缓慢是由于客户网络不稳定造成的，技术团队将在本周五前完成修复。”\n\n原始材料仅说明：客户希望下周三下午培训；人数尚未确认；故障原因尚未定位；没有明确修复时间。`;
