"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { GradingStatusBadge, Info, Loading, PageHead, formatValue } from "@/components/admin-ui";
import { GradingModuleDefinition, isGradeComplete, parseBreakdown } from "@/lib/grading";
import { examPartForType } from "@/lib/question-order";

export type CandidatePreset = { status: string; nonce?: number };
type CandidateRow = {
  id: string; name: string; position: string; phoneLast4: string; submittedAt?: string | null;
  submissionMode: "MANUAL" | "TIMEOUT" | null;
  objectiveScore: number; gradingProgress: { completed: number; total: number }; gradingStatus: string;
  finalScore: number | null; finalAbilityLevel: string | null; objectiveMaxScore: number;
};

export function AdminCandidates({ preset }: { preset: CandidatePreset }) {
  const [rows, setRows] = useState<CandidateRow[]>([]);
  const [positions, setPositions] = useState<string[]>([]);
  const [filters, setFilters] = useState({ search: "", position: "", status: preset.status, minScore: "", maxScore: "", order: "desc" });
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);

  useEffect(() => { setFilters((value) => ({ ...value, status: preset.status, minScore: "", maxScore: "" })); }, [preset]);
  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    const data = await fetch(`/api/admin/candidates?${params}`).then((response) => response.json());
    if (sequence !== requestSequence.current) return;
    setRows(data.candidates || []); setPositions(data.positions || []); setLoading(false);
  }, [filters]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const id = sessionStorage.getItem("openCandidate"); if (id) { setSelected(id); sessionStorage.removeItem("openCandidate"); } }, [preset]);

  function change(key: string, value: string) { setFilters((current) => ({ ...current, [key]: value })); }
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)); query.set("format", "csv");

  return <>
    <PageHead title="候选人答卷" desc="仅显示已手动提交或超时自动提交的答卷；最终成绩在四道人工题全部评分后生成" action={<a className="btn-secondary text-sm" href={`/api/admin/candidates?${query}`}>导出 CSV</a>} />
    <div className="p-5 sm:p-8">
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-3 xl:grid-cols-6">
        <input className="input" placeholder="搜索姓名/手机号后四位" value={filters.search} onChange={(event) => change("search", event.target.value)} />
        <select className="input" value={filters.position} onChange={(event) => change("position", event.target.value)}><option value="">全部岗位</option>{positions.map((position) => <option key={position}>{position}</option>)}</select>
        <select className="input" value={filters.status} onChange={(event) => change("status", event.target.value)}><option value="">全部评分状态</option><option value="NEEDS_REVIEW">待处理（待评分和评分中）</option><option value="PENDING">待评分</option><option value="GRADING">评分中</option><option value="GRADED">已评分</option></select>
        <input className="input" type="number" min="0" max="100" placeholder="最终分最低" value={filters.minScore} onChange={(event) => change("minScore", event.target.value)} />
        <input className="input" type="number" min="0" max="100" placeholder="最终分最高" value={filters.maxScore} onChange={(event) => change("maxScore", event.target.value)} />
        <select className="input" value={filters.order} onChange={(event) => change("order", event.target.value)}><option value="desc">时间从新到旧</option><option value="asc">时间从旧到新</option></select>
      </div>
      <div className="card overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["姓名", "应聘岗位", "提交时间", "提交方式", "客观题得分", "人工评分进度", "评分状态", "最终总分", "操作"].map((label) => <th className="p-4" key={label}>{label}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={9} className="p-10 text-center text-slate-400">加载中…</td></tr> : rows.length === 0 ? <tr><td colSpan={9} className="p-10 text-center text-slate-400">暂无匹配记录</td></tr> : rows.map((candidate) => <tr key={candidate.id} className="border-t border-slate-100"><td className="p-4"><p className="font-semibold">{candidate.name}</p><p className="mt-1 text-xs text-slate-400">{candidate.phoneLast4}</p></td><td className="p-4">{candidate.position}</td><td className="p-4">{new Date(candidate.submittedAt!).toLocaleString("zh-CN")}</td><td className="p-4">{submissionModeLabel(candidate.submissionMode)}</td><td className="p-4 font-semibold">{candidate.objectiveScore} / {candidate.objectiveMaxScore}</td><td className="p-4 font-bold">{candidate.gradingProgress.completed}/{candidate.gradingProgress.total}</td><td className="p-4"><GradingStatusBadge value={candidate.gradingStatus} /></td><td className="p-4">{candidate.finalScore === null ? <span className="font-medium text-amber-700">待人工评分</span> : <div><p className="font-bold">{candidate.finalScore}</p><p className="text-xs text-slate-500">{candidate.finalAbilityLevel}</p></div>}</td><td className="p-4"><button onClick={() => setSelected(candidate.id)} className="font-semibold text-blue-700">查看与评分</button></td></tr>)}</tbody></table></div>
    </div>
    {selected && <CandidateDetail id={selected} onClose={() => { setSelected(null); void load(); }} />}
  </>;
}

function CandidateDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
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
      <section className="card grid gap-4 p-5 text-sm sm:grid-cols-3 lg:grid-cols-4">
        <Info label="姓名" value={data.name} /><Info label="应聘岗位" value={data.position} /><Info label="手机号后四位" value={data.phoneLast4} /><Info label="考试版本" value={data.examVersion === "v2" ? "v2 · 24 题" : "v1 · 21 题"} />
        <Info label="开始时间" value={formatDate(data.startedAt)} /><Info label="提交时间" value={formatDate(data.submittedAt)} /><Info label="提交方式" value={submissionModeLabel(data.submissionMode)} /><Info label="用时" value={formatDuration(data.durationSeconds)} />
        <Info label="客观题得分" value={`${data.objectiveScore} / ${data.objectiveMaxScore}`} /><Info label="人工评分进度" value={`${progress.completed}/${progress.total}`} /><Info label="评分状态" value={data.gradingStatus} /><Info label="最终总分" value={data.finalScore === null ? "全部人工题评分后生成" : String(data.finalScore)} />
        {data.finalScore !== null && <><Info label="能力等级" value={data.abilityLevel || "—"} /><div className="lg:col-span-3"><p className="text-xs text-slate-400">能力标签</p><div className="mt-2 flex flex-wrap gap-2">{data.abilityTags.map((tag: string) => <span key={tag} className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-700">{tag}</span>)}</div></div></>}
      </section>

      <nav className="card flex flex-wrap items-center gap-2 p-4" aria-label="人工题评分导航">
        <span className="mr-2 text-sm font-bold text-slate-700">人工题：</span>
        {manualAnswers.map((answer: any) => {
          const definition = definitions.find((item) => item.id === answer.question.section);
          const grade = data.grades.find((item: any) => item.module === answer.question.section);
          const complete = definition ? isGradeComplete(grade, data.examVersion) : false;
          return <a key={answer.questionId} href={`#question-${answer.question.order}`} className={`rounded-lg px-3 py-2 text-xs font-semibold ${complete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>第 {answer.question.order} 题 · {complete ? "已评分" : "未评分"}</a>;
        })}
      </nav>

      <section className="space-y-4"><h3 className="text-lg font-bold">逐题答卷</h3>
        <details className="card overflow-hidden" open><summary className="cursor-pointer bg-slate-50 p-4 font-bold text-slate-800">客观题（{objectiveAnswers.length} 题，按题号排列）</summary><div className="space-y-4 border-t p-4">{objectiveAnswers.map((answer: any) => <AnswerCard key={answer.questionId} answer={answer} />)}</div></details>
        <div className="space-y-5"><h4 className="font-bold text-slate-800">主观题与 AI 应用</h4>{manualAnswers.map((answer: any) => {
          const definition = definitions.find((item) => item.id === answer.question.section);
          const grade = data.grades.find((item: any) => item.module === answer.question.section);
          return <AnswerCard key={answer.questionId} answer={answer} uploads={data.uploads} grading={definition ? <ManualGradeForm definition={definition} grade={grade} candidateId={id} questionId={answer.questionId} onSaved={() => void load()} /> : null} />;
        })}</div>
      </section>
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">四道人工题全部完成评分后，系统才生成最终总分、能力等级和能力标签；结果只用于辅助评价。</div>
    </div>
  </div></div>;
}

function AnswerCard({ answer, uploads = [], grading = null }: { answer: any; uploads?: any[]; grading?: ReactNode }) {
  const question = answer.question;
  const part = examPartForType(question.type);
  const isManual = question.correctAnswer === null;
  const hasAnswer = answerHasValue(answer.value);
  const objectiveCorrect = !isManual && hasAnswer && Number(answer.score) === Number(question.score);
  const objectiveStatus = !hasAnswer ? "未作答" : objectiveCorrect ? "正确" : "错误";
  const link = question.type === "CODING_SUBMISSION" && answer.value && typeof answer.value === "object" ? safeExternalLink(answer.value.links) : "";

  return <article id={`question-${question.order}`} className="card scroll-mt-24 overflow-hidden">
    <div className="border-b bg-slate-50 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold">第 {question.order} 题 · {part.navLabel}</p><p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{question.prompt}</p></div><div className="text-right"><p className="text-xs font-semibold text-slate-500">满分 {question.score} 分</p>{!isManual && <span className={`mt-2 inline-flex rounded-full px-2 py-1 text-xs font-bold ${objectiveCorrect ? "bg-emerald-100 text-emerald-700" : hasAnswer ? "bg-red-100 text-red-700" : "bg-slate-200 text-slate-600"}`}>{objectiveStatus}</span>}</div></div></div>
    <div className="space-y-4 p-4">
      {question.context && <div className="rounded-lg border border-blue-100 bg-blue-50 p-3"><p className="text-xs font-bold text-blue-700">题目材料</p><p className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">{question.context}</p></div>}
      <div className={`grid gap-4 ${isManual ? "" : "lg:grid-cols-2"}`}>
        <div><p className="text-xs font-bold text-slate-400">考生答案</p><pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6">{hasAnswer ? formatAnswerValue(answer) : "未作答"}</pre></div>
        {!isManual && <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs font-bold text-emerald-700">正确答案</p><p className="mt-2 whitespace-pre-wrap text-sm">{formatValue(question.correctAnswer)}</p><p className="mt-3 text-xs font-semibold text-emerald-800">得分：{answer.score ?? 0} / {question.score}</p></div>}
      </div>
      {link && <a href={link} target="_blank" rel="noopener noreferrer" className="block break-all text-sm font-semibold text-blue-700">打开在线网页 / Git 仓库链接 ↗</a>}
      {question.type === "CODING_SUBMISSION" && uploads.length > 0 && <div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-bold text-slate-500">作品附件</p>{uploads.map((file) => <a key={file.id} className="mt-2 block text-sm font-medium text-blue-700" href={`/api/admin/files/${file.id}`}>安全下载 {file.originalName}（{(file.size / 1024 / 1024).toFixed(2)} MB）</a>)}</div>}
      {isManual && question.rubric && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-bold text-amber-700">评分标准</p><p className="mt-1 text-sm leading-6 text-amber-950">{question.rubric}</p></div>}
      {grading}
    </div>
  </article>;
}

function ManualGradeForm({ definition, grade, candidateId, questionId, onSaved }: { definition: GradingModuleDefinition; grade: any; candidateId: string; questionId: string; onSaved: () => void }) {
  const existing = parseBreakdown(grade?.breakdown);
  const [scores, setScores] = useState<Record<string, string>>(Object.fromEntries(definition.criteria.map((criterion) => [criterion.id, existing[criterion.id] === undefined ? "" : String(existing[criterion.id])])));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const total = useMemo(() => Object.values(scores).reduce((sum, value) => sum + (value === "" ? 0 : Number(value) || 0), 0), [scores]);
  const legacy = grade && Object.keys(existing).length === 0;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaved(""); setSaving(true);
    const response = await fetch(`/api/admin/candidates/${candidateId}/grade`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, breakdown: scores }),
    });
    const payload = await response.json(); setSaving(false);
    if (!response.ok) return setError(payload.error || "评分保存失败");
    setSaved("已保存"); onSaved();
  }

  return <form id={`grade-${questionId}`} onSubmit={save} className="rounded-xl border border-blue-200 bg-blue-50/40 p-4" aria-label={`${definition.shortLabel}评分`}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">本题评分</p><p className="mt-1 text-xs text-slate-500">分项得分由服务端校验并自动合计</p></div><div className={`rounded-lg px-3 py-2 text-sm font-bold ${total > definition.maxScore ? "bg-red-50 text-red-700" : "bg-white text-slate-800"}`}>本题总分：{total} / {definition.maxScore}</div></div>
    {legacy && <p className="mt-3 rounded-lg bg-slate-100 p-3 text-xs text-slate-600">历史评分仅保存了本题总分 {grade.score} 分，继续按已评分兼容。重新填写全部分项并保存后，将使用分项评分。</p>}
    <fieldset className="mt-4"><legend className="text-sm font-bold text-slate-700">分项得分</legend><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{definition.criteria.map((criterion) => <label className="field" key={criterion.id}><span>{criterion.label}（满分 {criterion.maxScore} 分）</span><input className="input" aria-label={`${criterion.label}（满分${criterion.maxScore}分）`} type="number" min="0" max={criterion.maxScore} step="0.5" value={scores[criterion.id]} onChange={(event) => { setSaved(""); setScores((current) => ({ ...current, [criterion.id]: event.target.value })); }} placeholder="可暂存" /></label>)}</div></fieldset>
    {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="mt-4 flex items-center justify-end gap-3">{saved && <span role="status" className="text-sm font-semibold text-emerald-700">{saved}</span>}<button className="btn-primary text-sm" disabled={saving}>{saving ? "正在保存…" : "保存本题评分"}</button></div>
  </form>;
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
  try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : ""; } catch { return ""; }
}

function answerHasValue(value: unknown) {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") return Object.values(value).some((item) => String(item ?? "").trim().length > 0);
  return value !== null && value !== undefined;
}

function submissionModeLabel(value: string | null) {
  return value === "TIMEOUT" ? "超时自动提交" : value === "MANUAL" ? "手动提交" : "历史提交";
}

function formatDate(value: string) { return new Date(value).toLocaleString("zh-CN"); }

function formatDuration(totalSeconds: number) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0 ? `${hours} 小时 ${minutes} 分 ${rest} 秒` : `${minutes} 分 ${rest} 秒`;
}
