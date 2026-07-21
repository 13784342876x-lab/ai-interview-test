"use client";

import { FormEvent, useEffect, useState } from "react";
import { PageHead, SECTION_NAMES } from "@/components/admin-ui";
import { examPartForType } from "@/lib/question-order";

export function AdminQuestions() {
  const [questions, setQuestions] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [message, setMessage] = useState("");
  const load = () => fetch("/api/admin/questions").then((response) => response.json()).then((data) => setQuestions(data.questions || []));
  useEffect(() => { void load(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const options = String(form.get("options") || "").split("\n").map((item) => item.trim()).filter(Boolean);
    const answerRaw = String(form.get("correctAnswer") || "").trim();
    const type = String(form.get("type"));
    const correctAnswer = answerRaw ? (type === "MULTIPLE" ? answerRaw.split(/[,，]/).map((item) => item.trim()).filter(Boolean) : answerRaw) : null;
    const body = { title: form.get("title"), section: form.get("section"), type, prompt: form.get("prompt"), context: form.get("context"), options, correctAnswer, score: Number(form.get("score")), rubric: form.get("rubric"), order: Number(form.get("order")), enabled: form.get("enabled") === "on" };
    const response = await fetch(editing?.id ? `/api/admin/questions/${editing.id}` : "/api/admin/questions", { method: editing?.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json(); setMessage(response.ok ? "题目已保存" : data.error);
    if (response.ok) { setEditing(null); void load(); }
  }

  async function remove(id: string) {
    if (!confirm("确定删除此题？已有答卷引用时将自动停用。")) return;
    const response = await fetch(`/api/admin/questions/${id}`, { method: "DELETE" });
    const data = await response.json(); setMessage(data.message || "操作完成"); void load();
  }

  return <>
    <PageHead title="题库管理" desc="固定试卷：新增、编辑、排序、启停和维护正确答案" action={<button className="btn-primary text-sm" onClick={() => setEditing({ order: questions.length + 1, enabled: true, score: 1, section: "BASICS", type: "SINGLE" })}>新增题目</button>} />
    <div className="p-5 sm:p-8">{message && <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}<div className="card overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">题号</th><th className="p-4">排序值</th><th className="p-4">题型分类</th><th className="p-4">题目</th><th className="p-4">能力模块</th><th className="p-4">原始题型</th><th className="p-4">分值</th><th className="p-4">状态</th><th className="p-4">操作</th></tr></thead><tbody>{questions.map((question, index) => <tr className="border-t" key={question.id}><td className="p-4 font-bold">{index + 1}</td><td className="p-4">{question.order}</td><td className="p-4 font-semibold text-blue-700">{examPartForType(question.type).navLabel}</td><td className="max-w-md p-4 font-medium">{question.title}</td><td className="p-4">{SECTION_NAMES[question.section]}</td><td className="p-4 text-xs text-slate-500">{question.type}</td><td className="p-4">{question.score}</td><td className="p-4"><span className={`rounded-full px-2 py-1 text-xs ${question.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{question.enabled ? "启用" : "停用"}</span></td><td className="p-4"><button className="mr-4 font-semibold text-blue-700" onClick={() => setEditing(question)}>编辑</button><button className="text-red-600" onClick={() => void remove(question.id)}>删除</button></td></tr>)}</tbody></table></div></div>
    {editing && <QuestionEditor value={editing} onClose={() => setEditing(null)} onSave={save} />}
  </>;
}

function QuestionEditor({ value, onClose, onSave }: { value: any; onClose: () => void; onSave: (event: FormEvent<HTMLFormElement>) => void }) {
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4"><form onSubmit={onSave} className="card my-8 w-full max-w-3xl p-6 shadow-2xl"><div className="flex justify-between"><h2 className="text-xl font-bold">{value.id ? "编辑题目" : "新增题目"}</h2><button type="button" onClick={onClose} className="text-xl">×</button></div><div className="mt-5 grid gap-4 sm:grid-cols-3"><label className="field sm:col-span-2"><span>题目名称</span><input name="title" required defaultValue={value.title} /></label><label className="field"><span>顺序</span><input name="order" type="number" required defaultValue={value.order} /></label><label className="field"><span>模块</span><select name="section" defaultValue={value.section}>{Object.entries(SECTION_NAMES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="field"><span>题型</span><select name="type" defaultValue={value.type}>{["SINGLE", "MULTIPLE", "TRUE_FALSE", "SCENARIO_CHOICE", "LONG_TEXT", "CODING_SUBMISSION"].map((type) => <option key={type}>{type}</option>)}</select></label><label className="field"><span>分值</span><input name="score" type="number" min="0" step="0.5" required defaultValue={value.score} /></label><label className="field sm:col-span-3"><span>题干</span><textarea name="prompt" required className="textarea !min-h-28" defaultValue={value.prompt} /></label><label className="field sm:col-span-3"><span>题目材料（可选）</span><textarea name="context" className="textarea !min-h-24" defaultValue={value.context} /></label><label className="field"><span>选项（每行一个）</span><textarea name="options" className="textarea !min-h-28" defaultValue={value.options?.join("\n")} /></label><label className="field"><span>正确答案（多选逗号分隔）</span><textarea name="correctAnswer" className="textarea !min-h-28" defaultValue={Array.isArray(value.correctAnswer) ? value.correctAnswer.join("，") : value.correctAnswer ?? ""} /></label><label className="field"><span>评分说明</span><textarea name="rubric" className="textarea !min-h-28" defaultValue={value.rubric} /></label></div><label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={value.enabled} /> 启用题目</label><div className="mt-6 flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={onClose}>取消</button><button className="btn-primary">保存题目</button></div></form></div>;
}
