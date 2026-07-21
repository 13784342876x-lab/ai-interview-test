"use client";

import { useEffect, useState } from "react";
import { GradingStatusBadge, Loading, PageHead } from "@/components/admin-ui";

type DashboardData = {
  summary: {
    submitted: number;
    pending: number;
    grading: number;
    graded: number;
    average: number;
    highest: number;
    lowest: number;
  };
  recent: Array<{
    id: string;
    name: string;
    position: string;
    submittedAt: string;
    submissionMode: "MANUAL" | "TIMEOUT" | null;
    manualProgress: string;
    finalScore: number | null;
    gradingStatus: string;
  }>;
};

export function AdminDashboard({ onNeedsReview, onOpenCandidate }: {
  onNeedsReview: () => void;
  onOpenCandidate: (id: string) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    void fetch("/api/admin/dashboard")
      .then((response) => response.json())
      .then(setData);
  }, []);

  if (!data) {
    return <><PageHead title="数据看板" desc="已提交答卷与人工评分工作概览" /><Loading /></>;
  }

  const summary = [
    ["已提交答卷数", data.summary.submitted],
    ["待评分人数", data.summary.pending],
    ["评分中人数", data.summary.grading],
    ["已评分人数", data.summary.graded],
    ["已评分答卷平均总分", data.summary.average],
    ["已评分答卷最高分", data.summary.highest],
    ["已评分答卷最低分", data.summary.lowest],
  ] as const;

  return <>
    <PageHead
      title="数据看板"
      desc="成绩统计仅包含已完成全部人工评分的答卷"
      action={<button onClick={onNeedsReview} className="btn-primary text-sm">待评分答卷（{data.summary.pending + data.summary.grading}）</button>}
    />
    <div className="p-5 sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
        {summary.map(([label, value]) => <div className="card p-5" key={label}>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold">{value}</p>
        </div>)}
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-200 p-5"><h2 className="font-bold">最近提交记录</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr>
              <th className="p-4">姓名</th><th className="p-4">岗位</th><th className="p-4">提交时间</th>
              <th className="p-4">提交方式</th><th className="p-4">人工评分</th><th className="p-4">最终总分</th><th className="p-4">状态</th>
            </tr></thead>
            <tbody>{data.recent.map((item) => <tr key={item.id} onClick={() => onOpenCandidate(item.id)} className="cursor-pointer border-t border-slate-100 hover:bg-blue-50/40">
              <td className="p-4 font-semibold text-blue-700">{item.name}</td>
              <td className="p-4">{item.position}</td>
              <td className="p-4">{new Date(item.submittedAt).toLocaleString("zh-CN")}</td>
              <td className="p-4">{item.submissionMode === "TIMEOUT" ? <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">超时自动提交</span> : item.submissionMode === "MANUAL" ? "手动提交" : "历史提交"}</td>
              <td className="p-4 font-semibold">{item.manualProgress}</td>
              <td className="p-4 font-bold">{item.finalScore ?? "待人工评分"}</td>
              <td className="p-4"><GradingStatusBadge value={item.gradingStatus} /></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  </>;
}
