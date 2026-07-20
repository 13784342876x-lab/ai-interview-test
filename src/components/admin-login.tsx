"use client";
import { FormEvent, useState } from "react";

export function AdminLogin() {
  const [error,setError]=useState(""); const [loading,setLoading]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setLoading(true);setError("");const form=new FormData(e.currentTarget);const r=await fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:form.get('password')})});const d=await r.json();setLoading(false);if(!r.ok)return setError(d.error||'登录失败');location.reload();}
  return <main className="grid min-h-screen place-items-center bg-slate-100 p-5"><div className="w-full max-w-md"><a href="/" className="mb-5 inline-block text-sm text-slate-500 hover:text-blue-700">← 返回考试首页</a><form onSubmit={submit} className="card p-8 shadow-xl shadow-slate-300/40"><div className="grid size-12 place-items-center rounded-xl bg-slate-900 font-bold text-white">AI</div><h1 className="mt-5 text-2xl font-bold">管理员后台</h1><p className="mt-2 text-sm text-slate-500">密码仅在服务端校验，由环境变量 ADMIN_PASSWORD 配置。</p><label className="field mt-6"><span>管理员密码</span><input name="password" type="password" autoComplete="current-password" required autoFocus placeholder="请输入管理员密码" /></label>{error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}<button className="btn-primary mt-6 w-full" disabled={loading}>{loading?'正在登录…':'登录后台'}</button></form></div></main>;
}
