import { NextResponse } from "next/server";
import { passwordMatches, setAdminSession } from "@/lib/auth";
import { serviceUnavailable } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.password !== "string" || !passwordMatches(body.password)) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return NextResponse.json({ error: "管理员密码错误" }, { status: 401 });
    }
    await setAdminSession();
    return NextResponse.json({ ok: true });
  } catch {
    return serviceUnavailable("登录服务暂时不可用，请稍后重试");
  }
}
