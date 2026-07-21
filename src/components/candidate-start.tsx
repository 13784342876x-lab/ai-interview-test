"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const TOOLS = ["ChatGPT", "Codex", "DeepSeek", "Kimi", "豆包", "腾讯元宝", "Claude", "Gemini", "Cursor", "Claude Code", "其他"];

export function CandidateStart() {
  const router = useRouter();
  const [tools, setTools] = useState<string[]>([]);
  const [declaration, setDeclaration] = useState(false);
  const [continuousConfirmed, setContinuousConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!declaration) return setError("请先确认安全合规声明");
    if (!continuousConfirmed) return setError("请先确认考试计时不可暂停");
    if (!tools.length) return setError("请至少选择一种使用过的 AI 工具");
    const form = new FormData(event.currentTarget); setLoading(true);
    const response = await fetch("/api/exam/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      name: form.get("name"), position: form.get("position"), identifier: form.get("identifier"), examCode: form.get("examCode"), aiTools: tools,
      aiExperience: form.get("aiExperience"), usedCodingAI: form.get("usedCodingAI") === "yes", declaration, continuousConfirmed,
    }) });
    const data = await response.json(); setLoading(false);
    if (!response.ok) return setError(data.error || "无法开始考试");
    if (data.resumed) sessionStorage.setItem("examResumeNotice", "检测到尚未结束的考试，已恢复上次答题进度，计时不会重新开始。");
    if (data.submitted) sessionStorage.setItem("examResumeNotice", data.submissionMode === "TIMEOUT" ? "考试已于倒计时结束时自动提交。" : "该考试已经提交，不能重新开始同一场考试。");
    router.push("/exam");
  }

  return <form onSubmit={submit} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
    <div><p className="text-sm font-semibold text-blue-700">候选人信息</p><h2 className="mt-1 text-2xl font-bold text-slate-950">准备开始考试</h2><p className="mt-2 text-sm text-slate-500">请使用面试官提供的考试码。相同候选人编号仅可提交一次。</p></div>
    <div className="mt-6 grid gap-4 sm:grid-cols-2">
      <label className="field"><span>姓名 *</span><input required name="name" minLength={2} maxLength={50} placeholder="请输入姓名" /></label>
      <label className="field"><span>应聘岗位 *</span><input required name="position" minLength={2} maxLength={80} placeholder="例如：客户成功经理" /></label>
      <label className="field"><span>手机号后四位 / 候选人编号 *</span><input required name="identifier" minLength={4} maxLength={30} placeholder="例如：C2026001" /></label>
      <label className="field"><span>考试码 *</span><input required name="examCode" minLength={4} maxLength={30} placeholder="由面试官提供" /></label>
      <label className="field"><span>AI 使用时长 *</span><select name="aiExperience" required defaultValue=""><option value="" disabled>请选择</option><option>少于 3 个月</option><option>3—12 个月</option><option>1—2 年</option><option>2 年以上</option></select></label>
      <label className="field"><span>使用过 AI 编程工具 *</span><select name="usedCodingAI" defaultValue="no"><option value="no">否</option><option value="yes">是</option></select></label>
    </div>
    <fieldset className="mt-5"><legend className="text-sm font-medium text-slate-700">使用过的 AI 工具 *</legend><div className="mt-2 flex flex-wrap gap-2">{TOOLS.map((tool) => <label key={tool} className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-medium ${tools.includes(tool) ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'}`}><input type="checkbox" className="sr-only" checked={tools.includes(tool)} onChange={() => setTools((v) => v.includes(tool) ? v.filter((x) => x !== tool) : [...v, tool])} />{tool}</label>)}</div></fieldset>
    <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-950"><input type="checkbox" className="mt-1 size-4 accent-blue-700" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} /><span>我确认本次考试不会向公共 AI 工具上传真实客户资料、账号密码、合同信息、内部规划或其他敏感数据。</span></label>
    <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><input type="checkbox" className="mt-1 size-4 accent-blue-700" checked={continuousConfirmed} onChange={(e) => setContinuousConfirmed(e.target.checked)} /><span>考试开始后计时不可暂停。关闭页面、退出浏览器或断开网络不会停止计时。重新进入后将继续当前考试，倒计时结束后系统自动提交。</span></label>
    {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    <button type="submit" disabled={!declaration || !continuousConfirmed || loading} className="btn-primary mt-6 w-full">{loading ? "正在进入…" : "开始考试"}</button>
  </form>;
}
