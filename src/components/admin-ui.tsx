"use client";

import type { ReactNode } from "react";

export const SECTION_NAMES: Record<string, string> = { BASICS: "基础与工具", OFFICE: "办公实操", VERIFICATION: "结果核验", CODING: "AI 应用搭建题（Vibe Coding）", SAFETY: "安全合规" };

export function PageHead({ title, desc, action }: { title: string; desc: string; action?: ReactNode }) {
  return <header className="border-b border-slate-200 bg-white px-5 py-5 sm:px-8"><div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-2xl font-bold">{title}</h1><p className="mt-1 text-sm text-slate-500">{desc}</p></div>{action}</div></header>;
}

export function GradingStatusBadge({ value }: { value: string }) {
  const label = value === "GRADED" ? "已评分" : value === "GRADING" ? "评分中" : value === "UNSUBMITTED" ? "未提交" : "待评分";
  const classes = value === "GRADED" ? "bg-emerald-100 text-emerald-800" : value === "GRADING" ? "bg-blue-100 text-blue-800" : value === "UNSUBMITTED" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-900 ring-1 ring-amber-200";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${classes}`}>{label}</span>;
}

export function Loading() { return <div className="p-16 text-center text-sm text-slate-400">正在加载…</div>; }
export function Info({ label, value }: { label: string; value: string }) { return <div><p className="text-xs text-slate-400">{label}</p><p className="mt-1 font-medium">{value}</p></div>; }
export function formatValue(value: unknown) {
  if (Array.isArray(value)) return value.join("、");
  if (value && typeof value === "object") return Object.entries(value).map(([key, item]) => `${key}: ${String(item ?? "")}`).join("\n");
  return String(value ?? "");
}
