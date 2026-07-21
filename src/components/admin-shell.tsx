"use client";

import { useState } from "react";
import { AdminDashboard } from "@/components/admin-dashboard";
import { AdminCandidates, type CandidatePreset } from "@/components/admin-candidates";
import { AdminQuestions } from "@/components/admin-questions";

type Tab = "dashboard" | "candidates" | "questions";

export function AdminShell() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [candidatePreset, setCandidatePreset] = useState<CandidatePreset>({ recordView: "submitted", status: "" });

  function openCandidates(preset: CandidatePreset, candidateId?: string) {
    setCandidatePreset({ ...preset, nonce: Date.now() });
    if (candidateId) sessionStorage.setItem("openCandidate", candidateId);
    setTab("candidates");
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    location.reload();
  }

  return <div className="min-h-screen bg-slate-100 lg:flex">
    <aside className="border-b border-slate-800 bg-slate-950 text-white lg:fixed lg:inset-y-0 lg:w-64 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between p-5 lg:block">
        <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-blue-600 font-bold">AI</div><div><p className="font-semibold">能力评估后台</p><p className="text-xs text-slate-400">招聘辅助系统</p></div></div>
        <button onClick={logout} className="text-xs text-slate-400 lg:hidden">退出</button>
      </div>
      <nav className="flex gap-2 overflow-x-auto px-4 pb-4 lg:block lg:space-y-1">
        {([ ["dashboard", "数据看板"], ["candidates", "候选人"], ["questions", "题库管理"] ] as const).map(([id, label]) =>
          <button key={id} onClick={() => { if (id === "candidates") setCandidatePreset({ recordView: "submitted", status: "", nonce: Date.now() }); setTab(id); }} className={`whitespace-nowrap rounded-lg px-4 py-3 text-left text-sm font-medium lg:w-full ${tab === id ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800"}`}>{label}</button>)}
      </nav>
      <button onClick={logout} className="absolute bottom-5 left-5 hidden text-sm text-slate-400 hover:text-white lg:block">退出登录</button>
    </aside>
    <main className="min-w-0 flex-1 lg:ml-64">
      {tab === "dashboard"
        ? <AdminDashboard onNeedsReview={() => openCandidates({ recordView: "submitted", status: "NEEDS_REVIEW" })} onUnsubmitted={() => openCandidates({ recordView: "unsubmitted", status: "" })} onOpenCandidate={(id) => openCandidates({ recordView: "submitted", status: "" }, id)} />
        : tab === "candidates" ? <AdminCandidates preset={candidatePreset} /> : <AdminQuestions />}
    </main>
  </div>;
}
