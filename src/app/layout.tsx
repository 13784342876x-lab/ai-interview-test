import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "面试者 AI 使用能力测试",
  description: "用于招聘与新员工入职的 AI 实践能力评估系统",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
