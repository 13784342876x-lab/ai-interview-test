"use client";

import { FormEvent, MouseEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  normalizePhoneLast4Input,
  PHONE_LAST4_EMPTY_ERROR,
  PHONE_LAST4_FORMAT_ERROR,
  PHONE_LAST4_PATTERN,
} from "@/lib/phone-last4";

const TOOLS = ["ChatGPT", "Codex", "DeepSeek", "Kimi", "豆包", "腾讯元宝", "Claude", "Gemini", "Cursor", "Claude Code", "其他"];

type StartPayload = {
  name: FormDataEntryValue | null;
  position: FormDataEntryValue | null;
  phoneLast4: string;
  examCode: FormDataEntryValue | null;
  aiTools: string[];
  aiExperience: FormDataEntryValue | null;
  usedCodingAI: boolean;
  declaration: true;
};

type ConfirmationMode = "START" | "RESUME";

export function CandidateStart() {
  const router = useRouter();
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const [tools, setTools] = useState<string[]>([]);
  const [declaration, setDeclaration] = useState(false);
  const [phoneLast4, setPhoneLast4] = useState("");
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [confirmationMode, setConfirmationMode] = useState<ConfirmationMode | null>(null);
  const [pendingPayload, setPendingPayload] = useState<StartPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!confirmationMode) return;
    confirmButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !starting) setConfirmationMode(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [confirmationMode, starting]);

  function closeConfirmation() {
    if (!starting) setConfirmationMode(null);
  }

  function closeFromBackdrop(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) closeConfirmation();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!phoneLast4) return setError(PHONE_LAST4_EMPTY_ERROR);
    if (!PHONE_LAST4_PATTERN.test(phoneLast4)) return setError(PHONE_LAST4_FORMAT_ERROR);
    if (!event.currentTarget.checkValidity()) return event.currentTarget.reportValidity();
    if (!declaration) return setError("请先确认安全合规声明");
    if (!tools.length) return setError("请至少选择一种使用过的 AI 工具");

    const form = new FormData(event.currentTarget);
    const payload: StartPayload = {
      name: form.get("name"),
      position: form.get("position"),
      phoneLast4,
      examCode: form.get("examCode"),
      aiTools: tools,
      aiExperience: form.get("aiExperience"),
      usedCodingAI: form.get("usedCodingAI") === "yes",
      declaration: true,
    };
    setChecking(true);
    const response = await fetch("/api/exam/preflight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    setChecking(false);
    if (!response.ok) return setError(data.error || "无法检查考试状态");
    if (data.state === "SUBMITTED") {
      return setError(data.submissionMode === "TIMEOUT" ? "考试已于倒计时结束时自动提交。" : "该考试已经提交，不能重新开始同一场考试。");
    }
    if (data.state === "EXPIRED_EMPTY") {
      return setError("该考试已结束，且未检测到有效作答，不能重新开始。");
    }
    setPendingPayload(payload);
    setConfirmationMode(data.state === "RESUME" ? "RESUME" : "START");
  }

  async function confirmStart() {
    if (!pendingPayload || starting) return;
    setStarting(true);
    setError("");
    const response = await fetch("/api/exam/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...pendingPayload, continuousConfirmed: true }),
    });
    const data = await response.json();
    if (!response.ok) {
      setStarting(false);
      setConfirmationMode(null);
      return setError(data.error || "无法开始考试");
    }
    if (data.resumed) sessionStorage.setItem("examResumeNotice", "检测到尚未结束的考试，已恢复上次答题进度，计时不会重新开始。");
    if (data.submitted) sessionStorage.setItem("examResumeNotice", data.submissionMode === "TIMEOUT" ? "考试已于倒计时结束时自动提交。" : "该考试已经提交，不能重新开始同一场考试。");
    router.push("/exam");
  }

  const isResume = confirmationMode === "RESUME";

  return <>
    <form noValidate onSubmit={submit} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
      <div><p className="text-sm font-semibold text-blue-700">候选人信息</p><h2 className="mt-1 text-2xl font-bold text-slate-950">准备开始考试</h2><p className="mt-2 text-sm text-slate-500">请使用面试官提供的考试码。相同手机号后四位仅可提交一次。</p></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="field"><span>姓名 *</span><input required name="name" minLength={2} maxLength={50} placeholder="请输入姓名" /></label>
        <label className="field"><span>应聘岗位 *</span><input required name="position" minLength={2} maxLength={80} placeholder="例如：客户成功经理" /></label>
        <label className="field"><span>手机号后四位 *</span><input required name="phoneLast4" inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{4}" placeholder="请输入4位数字" value={phoneLast4} onChange={(event) => setPhoneLast4(normalizePhoneLast4Input(event.target.value))} /></label>
        <label className="field"><span>考试码 *</span><input required name="examCode" minLength={4} maxLength={30} placeholder="由面试官提供" /></label>
        <label className="field"><span>AI 使用时长 *</span><select name="aiExperience" required defaultValue=""><option value="" disabled>请选择</option><option>少于 3 个月</option><option>3—12 个月</option><option>1—2 年</option><option>2 年以上</option></select></label>
        <label className="field"><span>使用过 AI 编程工具 *</span><select name="usedCodingAI" defaultValue="no"><option value="no">否</option><option value="yes">是</option></select></label>
      </div>
      <fieldset className="mt-5"><legend className="text-sm font-medium text-slate-700">使用过的 AI 工具 *</legend><div className="mt-2 flex flex-wrap gap-2">{TOOLS.map((tool) => <label key={tool} className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-medium ${tools.includes(tool) ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600"}`}><input type="checkbox" className="sr-only" checked={tools.includes(tool)} onChange={() => setTools((value) => value.includes(tool) ? value.filter((item) => item !== tool) : [...value, tool])} />{tool}</label>)}</div></fieldset>
      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-950"><input type="checkbox" className="mt-1 size-4 accent-blue-700" checked={declaration} onChange={(event) => setDeclaration(event.target.checked)} /><span>我确认本次考试不会向公共 AI 工具上传真实客户资料、账号密码、合同信息、内部规划或其他敏感数据。</span></label>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={checking} className="btn-primary mt-6 w-full">{checking ? "正在检查考试状态……" : "开始考试"}</button>
    </form>

    {confirmationMode && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={closeFromBackdrop}>
      <section role="dialog" aria-modal="true" aria-labelledby="exam-confirmation-title" aria-describedby="exam-confirmation-description" className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
        <button type="button" aria-label="关闭确认窗口" disabled={starting} onClick={closeConfirmation} className="absolute right-4 top-4 rounded-lg p-2 text-xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed">×</button>
        <h2 id="exam-confirmation-title" className="pr-10 text-xl font-bold text-slate-950">{isResume ? "继续上次考试" : "考试开始确认"}</h2>
        <div id="exam-confirmation-description" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-950">
          {isResume ? <p>检测到你有一场尚未结束的考试。考试计时没有暂停，继续进入后将恢复上次的答案和当前剩余时间。</p> : <><p>考试时长为 60 分钟。确认开始后将立即计时，考试期间不可暂停。关闭页面、退出浏览器或断开网络不会停止计时；重新进入后将继续当前考试，倒计时结束后系统将自动提交。</p><p className="mt-3 font-medium">请确认设备、网络和 AI 工具已经准备就绪。</p></>}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" disabled={starting} onClick={closeConfirmation} className="btn-secondary">{isResume ? "返回" : "返回检查"}</button>
          <button ref={confirmButtonRef} type="button" disabled={starting} onClick={confirmStart} className="btn-primary min-w-40">{starting ? "正在进入考试……" : isResume ? "继续考试" : "确认开始考试"}</button>
        </div>
      </section>
    </div>}
  </>;
}
