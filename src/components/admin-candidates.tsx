"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GradingStatusBadge, Info, Loading, PageHead, formatValue } from "@/components/admin-ui";
import { GradingModuleDefinition, isGradeComplete, parseBreakdown } from "@/lib/grading";
import { examPartForType } from "@/lib/question-order";

export type CandidatePreset = { recordView: "submitted" | "unsubmitted"; status: string; nonce?: number };
type CandidateRow = {
  id: string; name: string; position: string; identifier: string; submittedAt?: string | null;
  objectiveScore: number; gradingProgress: { completed: number; total: number }; gradingStatus: string;
  finalScore: number | null; finalAbilityLevel: string | null; objectiveMaxScore: number;
};

export function AdminCandidates({ preset }: { preset: CandidatePreset }) {
  const [rows, setRows] = useState<CandidateRow[]>([]);
  const [positions, setPositions] = useState<string[]>([]);
  const [unsubmittedCount, setUnsubmittedCount] = useState(0);
  const [filters, setFilters] = useState({ search: "", position: "", status: preset.status, minScore: "", maxScore: "", order: "desc", recordView: preset.recordView });
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);

  useEffect(() => { setFilters((value) => ({ ...value, status: preset.status, recordView: preset.recordView, minScore: "", maxScore: "" })); }, [preset]);
  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    const data = await fetch(`/api/admin/candidates?${params}`).then((response) => response.json());
    if (sequence !== requestSequence.current) return;
    setRows(data.candidates || []); setPositions(data.positions || []); setUnsubmittedCount(data.unsubmittedCount || 0); setLoading(false);
  }, [filters]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const id = sessionStorage.getItem("openCandidate"); if (id) { setSelected(id); sessionStorage.removeItem("openCandidate"); } }, [preset]);

  function change(key: string, value: string) { setFilters((current) => ({ ...current, [key]: value })); }
  function switchRecords(recordView: "submitted" | "unsubmitted") { setFilters((current) => ({ ...current, recordView, status: "", minScore: "", maxScore: "" })); }
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)); query.set("format", "csv");

  return <>
    <PageHead title={filters.recordView === "submitted" ? "候选人答卷" : "未提交/异常记录"} desc={filters.recordView === "submitted" ? "默认仅显示已提交答卷；最终成绩在四个人工模块全部完成后生成" : "保留进行中记录用于刷新恢复、超时提交和异常排查"} action={<div className="flex gap-2">{filters.recordView === "submitted" ? <button className="btn-secondary text-sm" onClick={() => switchRecords("unsubmitted")}>未提交记录（{unsubmittedCount}）</button> : <button className="btn-secondary text-sm" onClick={() => switchRecords("submitted")}>返回已提交答卷</button>}<a className="btn-secondary text-sm" href={`/api/admin/candidates?${query}`}>导出 CSV</a></div>} />
    <div className="p-5 sm:p-8">
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-3 xl:grid-cols-6">
        <input className="input" placeholder="搜索姓名/编号" value={filters.search} onChange={(event) => change("search", event.target.value)} />
        <select className="input" value={filters.position} onChange={(event) => change("position", event.target.value)}><option value="">全部岗位</option>{positions.map((position) => <option key={position}>{position}</option>)}</select>
        {filters.recordView === "submitted" && <><select className="input" value={filters.status} onChange={(event) => change("status", event.target.value)}><option value="">全部评分状态</option><option value="NEEDS_REVIEW">待处理（待评分和评分中）</option><option value="PENDING">待评分</option><option value="GRADING">评分中</option><option value="GRADED">已评分</option></select><input className="input" type="number" min="0" max="100" placeholder="最终分最低" value={filters.minScore} onChange={(event) => change("minScore", event.target.value)} /><input className="input" type="number" min="0" max="100" placeholder="最终分最高" value={filters.maxScore} onChange={(event) => change("maxScore", event.target.value)} /></>}
        <select className="input" value={filters.order} onChange={(event) => change("order", event.target.value)}><option value="desc">时间从新到旧</option><option value="asc">时间从旧到新</option></select>
      </div>
      <div className="card overflow-x-auto"><table className="w-full min-w-[950px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["姓名", "应聘岗位", "提交时间", "客观题得分", "人工评分进度", "评分状态", "最终总分", "操作"].map((label) => <th className="p-4" key={label}>{label}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={8} className="p-10 text-center text-slate-400">加载中…</td></tr> : rows.length === 0 ? <tr><td colSpan={8} className="p-10 text-center text-slate-400">暂无匹配记录</td></tr> : rows.map((candidate) => <tr key={candidate.id} className="border-t border-slate-100"><td className="p-4"><p className="font-semibold">{candidate.name}</p><p className="mt-1 text-xs text-slate-400">{candidate.identifier}</p></td><td className="p-4">{candidate.position}</td><td className="p-4">{candidate.submittedAt ? new Date(candidate.submittedAt).toLocaleString("zh-CN") : "未提交"}</td><td className="p-4 font-semibold">{candidate.submittedAt ? `${candidate.objectiveScore} / ${candidate.objectiveMaxScore}` : "—"}</td><td className="p-4 font-bold">{candidate.submittedAt ? `${candidate.gradingProgress.completed}/${candidate.gradingProgress.total}` : "—"}</td><td className="p-4"><GradingStatusBadge value={candidate.gradingStatus} /></td><td className="p-4">{candidate.finalScore === null ? <span className="font-medium text-amber-700">待人工评分</span> : <div><p className="font-bold">{candidate.finalScore}</p><p className="text-xs text-slate-500">{candidate.finalAbilityLevel}</p></div>}</td><td className="p-4"><button onClick={() => setSelected(candidate.id)} className="font-semibold text-blue-700" disabled={!candidate.submittedAt}>查看与评分</button></td></tr>)}</tbody></table></div>
    </div>
    {selected && <CandidateDetail id={selected} onClose={() => { setSelected(null); void load(); }} />}
  </>;
}

function manualAnswer(candidate: any, moduleId: string) {
  return candidate.answers.find((answer: any) => answer.question.correctAnswer === null && answer.question.section === moduleId);
}

function CandidateDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [message, setMessage] = useState("");
  const load = useCallback(() => fetch(`/api/admin/candidates/${id}`).then((response) => response.json()).then((payload) => setData(payload.candidate)), [id]);
  useEffect(() => { void load(); }, [load]);

  if (!data) return <div className="fixed inset-0 z-50 bg-slate-950/40 lg:pl-64"><div className="ml-auto h-full w-full max-w-6xl bg-slate-50"><Loading /></div></div>;
  const progress = data.gradingProgress;
  const definitions = data.gradingModules as GradingModuleDefinition[];
  const objectiveAnswers = data.answers.filter((answer: any) => answer.question.correctAnswer !== null);
  const manualAnswers = data.answers.filter((answer: any) => answer.question.correctAnswer === null);

  return <div className="fixed inset-0 z-50 bg-slate-950/40 lg:pl-64"><div className="ml-auto h-full w-full max-w-6xl overflow-y-auto bg-slate-50 shadow-2xl">
    <div className="sticky top-0 z-20 flex items-center justify-between border-b bg-white p-5"><div><h2 className="text-xl font-bold">候选人答卷详情</h2><p className="text-sm text-slate-500">{data.name} · {data.position} · 人工评分 {progress.completed}/{progress.total}{data.finalScore !== null ? ` · 最终总分 ${data.finalScore}` : " · 最终总分待生成"}</p></div><button onClick={onClose} className="grid size-9 place-items-center rounded-lg bg-slate-100 text-xl" aria-label="关闭答卷详情">×</button></div>
    <div className="space-y-5 p-5 sm:p-7">
      {message && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}
      <section className="card grid gap-4 p-5 text-sm sm:grid-cols-3"><Info label="候选人编号" value={data.identifier} /><Info label="试卷版本" value={data.examVersion === "v2" ? "24 题新版" : "21 题历史版"} /><Info label="AI 使用时长" value={data.aiExperience} /><Info label="使用 AI 编程工具" value={data.usedCodingAI ? "是" : "否"} /><Info label="使用过的 AI 工具" value={data.aiTools.join("、")} /><Info label="客观题得分" value={`${data.objectiveScore} / ${data.objectiveMaxScore}`} /><Info label="最终能力等级" value={data.abilityLevel || "全部人工评分完成后生成"} />{data.finalScore !== null && <div className="sm:col-span-3"><p className="text-xs text-slate-400">能力标签</p><div className="mt-2 flex flex-wrap gap-2">{data.abilityTags.map((tag: string) => <span key={tag} className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-700">{tag}</span>)}</div></div>}</section>

      <section className="card p-5" aria-label="人工评分任务"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-bold">人工评分任务</h3><p className="mt-1 text-sm text-slate-500">完成 {progress.completed}/{progress.total} 个模块；全部完成后才生成最终总分、等级和标签。</p></div><GradingStatusBadge value={progress.status} /></div><div className="mt-5 grid gap-3 sm:grid-cols-2">{definitions.map((definition) => { const grade = data.grades.find((item: any) => item.module === definition.id); const complete = isGradeComplete(grade, data.examVersion); const started = Boolean(grade); const answer = manualAnswer(data, definition.id); return <div key={definition.id} className={`rounded-xl border p-4 ${complete ? "border-emerald-200 bg-emerald-50/60" : started ? "border-blue-200 bg-blue-50/60" : "border-amber-200 bg-amber-50/70"}`}><div className="flex items-start justify-between gap-3"><div><p className="font-bold">{definition.label}</p><p className="mt-1 text-xs text-slate-500">满分 {answer?.question.score ?? definition.maxScore} 分 · 当前 {grade ? `${grade.score} 分` : "未评分"}</p></div>{complete ? <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700">已评分</span> : started ? <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-700">评分中</span> : <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">待人工评分</span>}</div><div className="mt-4 flex gap-3 text-xs font-semibold"><a href={`#answer-${definition.id}`} className="text-slate-600 hover:text-blue-700">查看答案</a><a href={`#grade-${definition.id}`} className="text-blue-700">去评分 →</a></div></div>; })}</div></section>

      <section className="space-y-4"><h3 className="text-lg font-bold">逐题答卷</h3><details className="card overflow-hidden" open><summary className="cursor-pointer bg-slate-50 p-4 font-bold text-slate-800">客观题（{objectiveAnswers.length} 道已作答，可折叠）</summary><div className="space-y-4 border-t p-4">{objectiveAnswers.map((answer: any) => <AnswerCard key={answer.id} answer={answer} number={answer.question.order} />)}</div></details><div className="space-y-4"><h4 className="font-bold text-slate-800">主观题与 AI 应用</h4>{manualAnswers.map((answer: any) => <AnswerCard key={answer.id} answer={answer} number={answer.question.order} />)}</div></section>

      <section className="space-y-5"><h3 className="text-lg font-bold">人工评分表单</h3>{definitions.map((definition) => { const grade = data.grades.find((item: any) => item.module === definition.id); const answer = manualAnswer(data, definition.id); return <ManualGradeForm key={`${definition.id}-${grade?.updatedAt || "new"}`} definition={definition} grade={grade} answer={answer} uploads={data.uploads} candidateId={id} onSaved={(text) => { setMessage(text); void load(); }} />; })}</section>
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">系统仅在四个人工模块全部完成后生成最终总分、能力等级和标签；结果只用于辅助评价。</div>
    </div>
  </div></div>;
}

function AnswerCard({ answer, number }: { answer: any; number: number }) {
  const manualModule = answer.question.correctAnswer === null ? answer.question.section : null;
  const part = examPartForType(answer.question.type);
  return <section id={manualModule ? `answer-${manualModule}` : undefined} className="card scroll-mt-24 overflow-hidden" key={answer.id}><div className="border-b bg-slate-50 p-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-semibold text-blue-700">{part.navLabel}</p><p className="mt-1 font-semibold">{number}. {answer.question.title}</p></div><span className="text-xs text-slate-500">{answer.question.correctAnswer === null ? "人工评分" : `${answer.score} / ${answer.question.score} 分`}</span></div><p className="mt-2 text-sm text-slate-500">{answer.question.prompt}</p></div><div className="grid gap-4 p-4 lg:grid-cols-2"><div><p className="text-xs font-bold text-slate-400">候选人答案</p><pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6">{formatAnswerValue(answer)}</pre></div>{answer.question.correctAnswer !== null && <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs font-bold text-emerald-700">正确答案</p><p className="mt-2 text-sm">{formatValue(answer.question.correctAnswer)}</p></div>}{answer.question.rubric && <div className="rounded-lg bg-amber-50 p-3 lg:col-span-2"><p className="text-xs font-bold text-amber-700">评分说明</p><p className="mt-1 text-sm">{answer.question.rubric}</p></div>}</div></section>;
}

function formatAnswerValue(answer: any) {
  if (answer?.question?.type !== "CODING_SUBMISSION" || !answer.value || typeof answer.value !== "object") return formatValue(answer?.value);
  const labels: Record<string, string> = {
    links: "在线网页 / Git 仓库链接", tools: "使用的 AI 编程工具", readme: "README / 使用说明与测试方法",
    generated: "AI 生成了哪些部分", modified: "自己修改了哪些部分", errors: "遇到的错误及解决过程",
    tests: "如何测试功能", issues: "当前还存在的问题", external: "是否使用外部代码或组件",
  };
  return Object.entries(answer.value).filter(([, value]) => String(value ?? "").trim()).map(([key, value]) => `${labels[key] || key}：\n${String(value)}`).join("\n\n");
}

function safeExternalLink(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function ManualGradeForm({ definition, grade, answer, uploads, candidateId, onSaved }: { definition: GradingModuleDefinition; grade: any; answer: any; uploads: any[]; candidateId: string; onSaved: (message: string) => void }) {
  const existing = parseBreakdown(grade?.breakdown);
  const [scores, setScores] = useState<Record<string, string>>(Object.fromEntries(definition.criteria.map((criterion) => [criterion.id, existing[criterion.id] === undefined ? "" : String(existing[criterion.id])])));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const total = useMemo(() => Object.values(scores).reduce((sum, value) => sum + (value === "" ? 0 : Number(value) || 0), 0), [scores]);
  const legacy = grade && Object.keys(existing).length === 0;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaving(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/admin/candidates/${candidateId}/grade`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      module: definition.id,
      breakdown: scores,
      comment: form.get("comment"),
      riskTags: String(form.get("riskTags") || "").split(/[,，、]/).map((item) => item.trim()).filter(Boolean),
      reviewNotes: form.get("reviewNotes"),
    }) });
    const payload = await response.json(); setSaving(false);
    if (!response.ok) return setError(payload.error || "评分保存失败");
    onSaved(`评分已保存，人工评分进度已更新为 ${payload.progress.completed}/${payload.progress.total}`);
  }

  const link = safeExternalLink(answer?.value && typeof answer.value === "object" ? answer.value.links : "");
  return <form id={`grade-${definition.id}`} onSubmit={save} className="card scroll-mt-24 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-bold">{definition.label}</h4><p className="mt-1 text-xs text-slate-500">模块满分 {answer?.question.score ?? definition.maxScore} 分</p></div><div className={`rounded-lg px-3 py-2 text-sm font-bold ${total > definition.maxScore ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-800"}`}>模块总分：{total} / {definition.maxScore}</div></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2"><div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-bold text-slate-500">当前模块答案</p><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap font-sans text-sm leading-6">{formatAnswerValue(answer) || "候选人未填写"}</pre>{link && <a href={link} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-sm font-semibold text-blue-700">打开候选人提交链接 ↗</a>}{definition.id === "CODING" && uploads.length > 0 && <div className="mt-3 space-y-1">{uploads.map((file) => <a key={file.id} className="block text-sm font-medium text-blue-700" href={`/api/admin/files/${file.id}`}>安全下载 {file.originalName}（{(file.size / 1024 / 1024).toFixed(2)} MB）</a>)}</div>}</div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-bold text-amber-700">评分标准</p><p className="mt-2 text-sm leading-6 text-amber-950">{answer?.question.rubric || definition.criteria.map((criterion) => `${criterion.label}${criterion.maxScore}分`).join("；")}</p></div></div>
    {legacy && <p className="mt-4 rounded-lg bg-slate-100 p-3 text-xs text-slate-600">此模块是旧版总分评分（{grade.score} 分），已兼容视为“已评分”。如填写并保存分项，将按新评分标准更新。</p>}
    <fieldset className="mt-5"><legend className="text-sm font-bold text-slate-700">分项得分</legend><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{definition.criteria.map((criterion) => <label className="field" key={criterion.id}><span>{criterion.label}（满分 {criterion.maxScore} 分）</span><input className="input" aria-label={`${criterion.label}（满分${criterion.maxScore}分）`} type="number" min="0" max={criterion.maxScore} step="0.5" value={scores[criterion.id]} onChange={(event) => setScores((current) => ({ ...current, [criterion.id]: event.target.value }))} placeholder="可暂存" /></label>)}</div></fieldset>
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="field"><span>评语</span><textarea name="comment" className="textarea !min-h-24" defaultValue={grade?.comment} /></label><label className="field"><span>风险标签（逗号分隔）</span><textarea name="riskTags" className="textarea !min-h-24" defaultValue={grade?.riskTags?.join("、")} /></label><label className="field sm:col-span-2"><span>面试复盘记录</span><textarea name="reviewNotes" className="textarea !min-h-24" defaultValue={grade?.reviewNotes} /></label></div>
    {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="mt-4 flex items-center justify-between gap-3"><p className="text-xs text-slate-500">允许先保存部分分项；填完全部分项后该模块计入完成进度。</p><button className="btn-primary text-sm" disabled={saving}>{saving ? "正在保存…" : "保存评分"}</button></div>
  </form>;
}
