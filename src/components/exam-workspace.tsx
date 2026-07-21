"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCountdown, isAnswered } from "@/lib/timer";
import { EXAM_PARTS, examPartForType } from "@/lib/question-order";

type Question = { id: string; type: string; prompt: string; context?: string|null; options?: string[]|null; score: number; order: number };
type Candidate = { name: string; examVersion: string; startedAt: string; submittedAt?: string|null; submissionMode?: "MANUAL"|"TIMEOUT"|null; status: string; answers: { questionId: string; value: unknown }[]; uploads: Upload[] };
type ServerTiming = { serverNow: string; deadlineAt: string; remainingSeconds: number };
type Upload = { id: string; originalName: string; size: number };

export function ExamWorkspace() {
  const [candidate, setCandidate] = useState<Candidate|null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [current, setCurrent] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [saveState, setSaveState] = useState("已保存");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingValues = useRef<Record<string, unknown>>({});
  const autoSubmitted = useRef(false);
  const timingAnchor = useRef({ remainingSeconds: 0, at: 0 });

  const load = useCallback(async () => {
    const response = await fetch("/api/exam/session", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) return setError(data.error || "无法加载考试");
    setCandidate(data.candidate); setQuestions(data.questions);
    setAnswers(Object.fromEntries(data.candidate.answers.map((a: Candidate["answers"][number]) => [a.questionId, a.value])));
    const timing = data.timing as ServerTiming;
    timingAnchor.current = { remainingSeconds: timing.remainingSeconds, at: performance.now() };
    setSeconds(timing.remainingSeconds);
    const resumeNotice = sessionStorage.getItem("examResumeNotice");
    if (resumeNotice) { setNotice(resumeNotice); sessionStorage.removeItem("examResumeNotice"); }
  }, []);

  useEffect(() => { const activeTimers = timers.current; void load(); return () => Object.values(activeTimers).forEach(clearTimeout); }, [load]);

  useEffect(() => {
    if (!candidate || candidate.submittedAt) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [candidate]);

  useEffect(() => {
    if (!candidate || candidate.submittedAt) return;
    const resyncWhenVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", resyncWhenVisible);
    return () => document.removeEventListener("visibilitychange", resyncWhenVisible);
  }, [candidate, load]);

  const persist = useCallback(async (questionId: string, value: unknown) => {
    setSaveState("正在保存…");
    const response = await fetch("/api/exam/answers", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionId, value }) });
    const data = await response.json();
    if (response.ok) {
      if (pendingValues.current[questionId] === value) delete pendingValues.current[questionId];
      setSaveState(`已保存 ${new Date(data.savedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`);
    } else { setSaveState("保存失败"); setError(data.error || "保存失败"); }
    return response.ok;
  }, []);

  const submit = useCallback(async (automatic = false) => {
    if (submitting || candidate?.submittedAt) return;
    setSubmitting(true); setConfirming(false);
    Object.values(timers.current).forEach(clearTimeout);
    await Promise.all(Object.entries(pendingValues.current).map(([questionId, value]) => persist(questionId, value)));
    const response = await fetch("/api/exam/submit", { method: "POST" });
    const data = await response.json(); setSubmitting(false);
    if (!response.ok) return setError(data.error || "提交失败");
    setCandidate((c) => c ? { ...c, submittedAt: data.submittedAt, submissionMode: data.submissionMode, status: data.status } : c);
    if (automatic || data.submissionMode === "TIMEOUT") setNotice("考试已于倒计时结束时自动提交。");
  }, [candidate?.submittedAt, persist, submitting]);

  useEffect(() => {
    if (!candidate || candidate.submittedAt) return;
    const tick = setInterval(() => {
      const elapsed = Math.floor((performance.now() - timingAnchor.current.at) / 1000);
      const left = Math.max(0, timingAnchor.current.remainingSeconds - elapsed); setSeconds(left);
      if (left === 0 && !autoSubmitted.current) { autoSubmitted.current = true; void submit(true); }
    }, 1000);
    return () => clearInterval(tick);
  }, [candidate, submit]);

  function change(questionId: string, value: unknown) {
    if (candidate?.submittedAt) return;
    setAnswers((old) => ({ ...old, [questionId]: value })); setSaveState("等待保存…");
    pendingValues.current[questionId] = value;
    clearTimeout(timers.current[questionId]);
    timers.current[questionId] = setTimeout(() => { void persist(questionId, value); }, 650);
  }

  const incomplete = useMemo(() => questions.map((q, i) => ({ q, i })).filter(({ q }) => !isQuestionAnswered(q, answers[q.id], candidate?.uploads || [])), [questions, answers, candidate?.uploads]);
  const question = questions[current];
  if (error && !candidate) return <div className="grid min-h-screen place-items-center bg-slate-50 p-6"><div className="card max-w-md p-8 text-center"><h1 className="text-xl font-bold">无法进入考试</h1><p className="mt-3 text-slate-600">{error}</p><a className="btn-primary mt-6 inline-block" href="/">返回首页</a></div></div>;
  if (!candidate || !question) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">正在加载试卷…</div>;
  if (candidate.submittedAt) return <Submitted name={candidate.name} submittedAt={candidate.submittedAt} submissionMode={candidate.submissionMode} notice={notice || error} />;
  const currentPart = examPartForType(question.type);
  const isAiBuild = currentPart.id === "AI_BUILD";

  return <div className="min-h-screen bg-slate-50">
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div><p className="font-bold text-slate-900">AI 使用能力测试</p><p className="text-xs text-slate-500">考生：{candidate.name}</p></div>
        <div className="flex items-center gap-3"><span className={`hidden text-xs sm:inline ${saveState === '保存失败' ? 'text-red-600' : 'text-slate-500'}`}>● {saveState}</span><div className={`rounded-lg px-3 py-2 font-mono text-sm font-bold ${seconds < 300 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-800'}`}>剩余 {formatCountdown(seconds)}</div></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[280px_1fr]">
      <aside className="border-b border-slate-200 bg-white p-4 lg:sticky lg:top-[65px] lg:h-[calc(100vh-65px)] lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="mb-4 flex items-center justify-between text-xs"><span className="text-slate-500">完成进度</span><span className="font-semibold text-blue-700">{questions.length - incomplete.length}/{questions.length}</span></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600" style={{ width: `${(questions.length-incomplete.length)/questions.length*100}%` }} /></div>
        <nav aria-label="按题型分组的答题导航" className="mt-5 max-h-56 space-y-4 overflow-y-auto lg:max-h-none">{EXAM_PARTS.map((part) => {
          const partQuestions = questions.map((item, index) => ({ item, index })).filter(({ item }) => examPartForType(item.type).id === part.id);
          if (partQuestions.length === 0) return null;
          return <section key={part.id} aria-label={part.navLabel}><p className="mb-2 text-xs font-semibold text-slate-600">{part.navLabel}</p><div className="grid grid-cols-8 gap-1.5 lg:grid-cols-5">{partQuestions.map(({ item, index }) => <button key={item.id} onClick={() => setCurrent(index)} aria-label={`第${index+1}题`} title={`第 ${index+1} 题`} className={`grid aspect-square place-items-center rounded-lg border text-xs font-semibold ${current===index ? 'border-blue-700 bg-blue-700 text-white' : isQuestionAnswered(item, answers[item.id], candidate.uploads) ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'}`}>{index+1}</button>)}</div></section>;
        })}</nav>
        <div className="mt-5 border-t border-slate-200 pt-4"><div className="mb-3 flex gap-4 text-xs text-slate-500"><span>● <b className="text-emerald-600">已完成</b></span><span>○ 未完成</span></div><button onClick={() => setConfirming(true)} className="btn-primary w-full">提交试卷</button></div>
      </aside>
      <main className="p-4 sm:p-7 lg:p-10"><div className="mx-auto max-w-4xl">
        {notice && <div role="status" className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">{notice}<button className="float-right" onClick={()=>setNotice("")}>×</button></div>}
        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}<button className="float-right" onClick={()=>setError("")}>×</button></div>}
        <div className={`card overflow-hidden ${isAiBuild ? "ring-1 ring-blue-200" : ""}`}><div className="border-b border-slate-200 px-5 py-5 sm:px-8"><div className="flex items-center justify-between gap-3"><h1 className="text-lg font-bold text-slate-950 sm:text-xl">{candidateQuestionHeading(current + 1, question.type)}</h1><span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{question.score} 分</span></div><p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700">{question.prompt}</p></div>
          <div className={`p-5 sm:p-8 ${isAiBuild ? "bg-blue-50/20" : ""}`}>{question.context && <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50/60 p-5"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-blue-700">题目材料</p><p className="whitespace-pre-line text-sm leading-7 text-slate-700">{question.context}</p></div>}<AnswerField question={question} value={answers[question.id]} onChange={(v) => change(question.id, v)} onUploads={(uploads) => setCandidate((c) => c ? {...c, uploads} : c)} uploads={candidate.uploads} examVersion={candidate.examVersion} /></div>
        </div>
        <div className="mt-5 flex justify-between"><button className="btn-secondary" disabled={current===0} onClick={() => setCurrent((i)=>i-1)}>上一题</button><button className="btn-primary" onClick={() => current === questions.length-1 ? setConfirming(true) : setCurrent((i)=>i+1)}>{current===questions.length-1 ? '检查并提交' : '下一题'}</button></div>
      </div></main>
    </div>
    {confirming && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"><div role="dialog" aria-modal="true" className="card w-full max-w-lg p-6 shadow-2xl"><h2 className="text-xl font-bold">确认提交试卷</h2>{incomplete.length ? <><p className="mt-3 text-sm text-amber-700">还有 {incomplete.length} 道题未完成：</p><div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-auto">{incomplete.map(({q,i}) => <button key={q.id} onClick={()=>{setCurrent(i);setConfirming(false)}} className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">第 {i+1} 题</button>)}</div></> : <p className="mt-3 text-sm text-emerald-700">所有题目均已填写。</p>}<ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-600"><li>提交后不能修改；</li><li>未作答题目按未完成处理；</li><li>主观题由面试官评分；</li><li>确认后立即结束考试。</li></ul><div className="mt-6 flex justify-end gap-3"><button className="btn-secondary" onClick={()=>setConfirming(false)}>继续检查</button><button className="btn-primary" disabled={submitting} onClick={()=>void submit(false)}>{submitting?'正在提交…':'确认提交'}</button></div></div></div>}
  </div>;
}

export function AnswerField({ question, value, onChange, uploads, onUploads, examVersion = "v2" }: { question: Question; value: unknown; onChange: (v: unknown)=>void; uploads: Upload[]; onUploads:(v:Upload[])=>void; examVersion?: string }) {
  if (["SINGLE","TRUE_FALSE","SCENARIO_CHOICE"].includes(question.type)) return <div className="space-y-3">{question.options?.map((option) => <label key={option} className={`flex cursor-pointer gap-3 rounded-xl border p-4 text-sm ${value===option?'border-blue-500 bg-blue-50':'border-slate-200 hover:border-blue-300'}`}><input type="radio" name={question.id} checked={value===option} onChange={()=>onChange(option)} className="mt-0.5 accent-blue-700"/><span>{option}</span></label>)}</div>;
  if (question.type === "MULTIPLE") { const selected = Array.isArray(value) ? value as string[] : []; return <div className="space-y-3">{question.options?.map((option) => <label key={option} className={`flex cursor-pointer gap-3 rounded-xl border p-4 text-sm ${selected.includes(option)?'border-blue-500 bg-blue-50':'border-slate-200 hover:border-blue-300'}`}><input type="checkbox" checked={selected.includes(option)} onChange={()=>onChange(selected.includes(option)?selected.filter((x)=>x!==option):[...selected,option])} className="mt-0.5 accent-blue-700"/><span>{option}</span></label>)}</div>; }
  if (question.type === "CODING_SUBMISSION") return <CodingAnswer value={(value && typeof value==='object' ? value : {}) as Record<string,string>} onChange={onChange} uploads={uploads} onUploads={onUploads} examVersion={examVersion} />;
  return <div><label className="mb-2 block text-sm font-semibold text-slate-700">你的回答</label><textarea className="textarea" value={typeof value==='string'?value:''} onChange={(e)=>onChange(e.target.value)} placeholder="请按题目要求完整作答，并清楚区分事实、判断与待确认信息…"/><p className="mt-2 text-right text-xs text-slate-400">{typeof value==='string'?value.length:0} 字</p></div>;
}

const LEGACY_CODING_FIELDS = [["links","在线网页 / Git 仓库链接"],["tools","使用的 AI 编程工具"],["generated","AI 生成了哪些部分"],["modified","自己修改了哪些部分"],["errors","遇到的错误及解决过程"],["tests","如何测试功能"],["issues","当前还存在的问题"],["external","是否使用外部代码或组件"]] as const;

export function questionTypeLabel(type: string) {
  if (type === "MULTIPLE") return "多选题";
  if (type === "TRUE_FALSE") return "判断题";
  if (type === "LONG_TEXT") return "主观题";
  if (type === "CODING_SUBMISSION") return "AI 应用";
  return "单选题";
}

export function candidateQuestionHeading(number: number, type: string) {
  return `第 ${number} 题 · ${questionTypeLabel(type)}`;
}

export function isQuestionAnswered(question: Question, value: unknown, uploads: Upload[]) {
  if (question.type !== "CODING_SUBMISSION") return isAnswered(value);
  const source = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  let validLink = false;
  try {
    const link = new URL(typeof source.links === "string" ? source.links.trim() : "");
    validLink = link.protocol === "http:" || link.protocol === "https:";
  } catch {}
  return validLink || uploads.length > 0;
}

function CodingAnswer({value,onChange,uploads,onUploads,examVersion}:{value:Record<string,string>;onChange:(v:unknown)=>void;uploads:Upload[];onUploads:(v:Upload[])=>void;examVersion:string}) {
  const [uploading,setUploading]=useState(false); const [message,setMessage]=useState("");
  async function upload(file?:File){ if(!file)return; setUploading(true);setMessage("");const form=new FormData();form.append('file',file);const r=await fetch('/api/exam/upload',{method:'POST',body:form});const d=await r.json();setUploading(false);if(!r.ok)return setMessage(d.error||'上传失败');onUploads([...uploads,d.upload]);setMessage('上传成功'); }
  if (examVersion !== "v2") return <div className="space-y-4"><div className="grid gap-4 sm:grid-cols-2">{LEGACY_CODING_FIELDS.map(([key,label])=><label key={key} className="field"><span>{label}</span>{key==='links'?<input className="input" value={value[key]||''} onChange={(e)=>onChange({...value,[key]:e.target.value})} placeholder="https://…（没有可留空）"/>:<textarea className="textarea !min-h-28" value={value[key]||''} onChange={(e)=>onChange({...value,[key]:e.target.value})} />}</label>)}</div><AttachmentBox uploading={uploading} message={message} uploads={uploads} upload={upload} /></div>;
  return <div className="space-y-5">
    <label className="field"><span>在线网页 / Git 仓库链接</span><input className="input" type="url" value={value.links||''} onChange={(event)=>onChange({...value,links:event.target.value})} placeholder="https://…（没有可留空）" /></label>
    <label className="field"><span>使用的 AI 编程工具</span><textarea className="textarea !min-h-28" value={value.tools||''} onChange={(event)=>onChange({...value,tools:event.target.value})} placeholder="例如：ChatGPT、Codex、Claude Code、Cursor、DeepSeek、Gemini 或其他工具" /></label>
    <label className="field"><span>README / 使用说明与测试方法</span><textarea className="textarea !min-h-52" value={value.readme||''} onChange={(event)=>onChange({...value,readme:event.target.value})} placeholder={'请至少说明：\n1. 如何打开或启动作品；\n2. 主要功能与基本使用步骤；\n3. 如何验证核心功能正常；\n4. 如有必要，说明运行环境或依赖。'} /></label>
    <AttachmentBox uploading={uploading} message={message} uploads={uploads} upload={upload} />
    {!value.links?.trim() && uploads.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-800">在线链接与作品附件至少提交一项，否则不能提交该题。</p>}
  </div>;
}

function AttachmentBox({uploading,message,uploads,upload}:{uploading:boolean;message:string;uploads:Upload[];upload:(file?:File)=>Promise<void>}) {
  return <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5"><p className="text-sm font-semibold">作品附件</p><p className="mt-1 text-xs leading-5 text-slate-500">支持 ZIP、HTML、PDF、PNG、JPG；单个文件不超过 20MB。上传的代码和文件不会被系统执行。</p><input aria-label="上传作品附件" type="file" accept=".zip,.html,.pdf,.png,.jpg,.jpeg" disabled={uploading} className="mt-3 block w-full text-sm" onChange={(event)=>void upload(event.target.files?.[0])}/>{message&&<p className="mt-2 text-xs text-blue-700">{message}</p>}{uploads.length>0&&<ul className="mt-3 space-y-1 text-xs text-slate-600">{uploads.map((file)=><li key={file.id}>✓ {file.originalName}（{(file.size/1024/1024).toFixed(2)} MB）</li>)}</ul>}</div>;
}

function Submitted({name,submittedAt,submissionMode,notice}:{name:string;submittedAt:string;submissionMode?:"MANUAL"|"TIMEOUT"|null;notice:string}) { return <div className="grid min-h-screen place-items-center bg-slate-50 p-6"><div className="card max-w-lg p-9 text-center shadow-xl shadow-slate-200/60"><div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-3xl text-emerald-700">✓</div><h1 className="mt-5 text-2xl font-bold">考试已提交</h1><p className="mt-3 text-slate-600">{name}，你的答卷已安全保存，提交后不能再次修改。</p>{(submissionMode === "TIMEOUT" || notice)&&<p className="mt-3 text-sm text-amber-700">{notice || "考试已于倒计时结束时自动提交。"}</p>}<div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">提交时间：{new Date(submittedAt).toLocaleString('zh-CN')}<br/>结果将由面试官完成复核与人工评分。</div><p className="mt-5 text-xs text-slate-400">系统不会向候选人展示标准答案，也不会自动作出录用或淘汰决定。</p><a href="/" className="btn-secondary mt-6 inline-block">返回首页</a></div></div>; }
