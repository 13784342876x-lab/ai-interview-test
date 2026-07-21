import { CandidateStart } from "@/components/candidate-start";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-blue-700 text-sm font-bold text-white">AI</div>
            <div><p className="font-semibold text-slate-900">人才能力评估中心</p><p className="text-xs text-slate-500">企业内部测试系统</p></div>
          </div>
          <a href="/admin" className="text-sm font-medium text-slate-500 hover:text-blue-700">管理员入口</a>
        </div>
      </header>
      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1.05fr_.95fr] lg:py-16">
        <div>
          <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">招聘与入职 · AI 实践能力评估</span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">面试者 AI 使用能力测试</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">允许使用任意 AI 工具。我们关注的不是复杂提示词，而是你如何选择工具、完成工作、核验结果、解决问题并保护数据安全。</p>
          <div className="mt-8 grid grid-cols-3 gap-3">
            {[['60 分钟','考试时间'],['100 分','考试总分'],['24 题','总题数']].map(([value,label]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{label}</p></div>)}
          </div>
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">考试说明</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
              <li>• 可使用 ChatGPT、Codex、DeepSeek、Kimi、豆包、Claude、Gemini、Cursor 等工具。</li>
              <li>• 客观题由系统评分，文字作答题和最后一题“AI 应用”由面试官评分。</li>
              <li>• 页面会自动保存；时间结束自动提交，提交后不可修改且不展示标准答案。</li>
              <li>• AI 仅作辅助，所有对外内容和业务判断都需要你人工复核。</li>
            </ul>
          </div>
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="font-semibold text-amber-950">安全合规要求</p>
            <p className="mt-2 text-sm leading-6 text-amber-900">本试卷材料均为虚构。请勿向公共 AI 上传任何真实客户资料、账号密码、合同、内部规划、API Key、Token 或未脱敏日志。</p>
          </div>
        </div>
        <CandidateStart />
      </section>
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400">本系统只提供能力辅助评价，不自动作出录用或淘汰决定。</footer>
    </main>
  );
}
