"use client";

import { useEffect, useState } from "react";
import { GradingStatusBadge, Loading, PageHead, SECTION_NAMES } from "@/components/admin-ui";

export function AdminDashboard({ onNeedsReview, onUnsubmitted, onOpenCandidate }: { onNeedsReview: () => void; onUnsubmitted: () => void; onOpenCandidate: (id: string) => void }) {
  const [data, setData] = useState<any>(null);
  useEffect(() => { void fetch("/api/admin/dashboard").then((response) => response.json()).then(setData); }, []);
  if (!data) return <><PageHead title="数据看板" desc="已提交答卷与人工评分工作概览" /><Loading /></>;

  const summary = [
    ["已提交答卷", data.summary.submitted],
    ["待评分人数", data.summary.pending],
    ["评分中人数", data.summary.grading],
    ["已评分人数", data.summary.graded],
    ["已评分平均分", data.summary.average],
    ["已评分最高分", data.summary.highest],
    ["已评分最低分", data.summary.lowest],
  ];

  return <>
    <PageHead title="数据看板" desc="成绩统计仅包含已完成人工评分的答卷" action={<button onClick={onNeedsReview} className="btn-primary text-sm">待评分答卷（{data.summary.pending + data.summary.grading}）</button>} />
    <div className="p-5 sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">{summary.map(([label, value]) => <div className="card p-5" key={label}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}</div>
      {data.summary.unsubmitted > 0 && <button onClick={onUnsubmitted} className="mt-4 text-sm font-medium text-slate-500 hover:text-blue-700">查看未提交/异常记录（{data.summary.unsubmitted}）→</button>}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="card p-6"><h2 className="font-bold">已评分答卷模块均分</h2><div className="mt-5 space-y-4">{Object.entries(data.moduleAverages).map(([key, value]) => { const max = key === "BASICS" ? 24 : key === "OFFICE" ? 10 : key === "VERIFICATION" ? 12 : key === "CODING" ? 32 : 22; return <div key={key}><div className="mb-1 flex justify-between text-sm"><span>{SECTION_NAMES[key]}</span><b>{String(value)} / {max}</b></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-600" style={{ width: `${Number(value) / max * 100}%` }} /></div></div>; })}</div></section>
        <section className="card p-6"><h2 className="font-bold">已评分答卷分数段</h2><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{data.distribution.map((item: any) => <div key={item.label} className="rounded-xl bg-slate-50 p-4 text-center"><p className="text-2xl font-bold text-blue-700">{item.count}</p><p className="mt-1 text-xs text-slate-500">{item.label}</p></div>)}</div><p className="mt-5 text-xs leading-5 text-slate-500">待评分、评分中和未提交记录均不参与均分、极值与分数段统计。</p></section>
      </div>
      <section className="card mt-6 overflow-hidden"><div className="border-b border-slate-200 p-5"><h2 className="font-bold">最近提交记录</h2></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">姓名</th><th className="p-4">岗位</th><th className="p-4">提交时间</th><th className="p-4">人工评分</th><th className="p-4">最终总分</th><th className="p-4">状态</th></tr></thead><tbody>{data.recent.map((item: any) => <tr key={item.id} onClick={() => onOpenCandidate(item.id)} className="cursor-pointer border-t border-slate-100 hover:bg-blue-50/40"><td className="p-4 font-semibold text-blue-700">{item.name}</td><td className="p-4">{item.position}</td><td className="p-4">{new Date(item.submittedAt).toLocaleString("zh-CN")}</td><td className="p-4 font-semibold">{item.manualProgress}</td><td className="p-4 font-bold">{item.finalScore ?? "待人工评分"}</td><td className="p-4"><GradingStatusBadge value={item.gradingStatus} /></td></tr>)}</tbody></table></div></section>
    </div>
  </>;
}
