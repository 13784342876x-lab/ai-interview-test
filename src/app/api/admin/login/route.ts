import { NextResponse } from "next/server";
import { passwordMatches, setAdminSession } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.password !== "string" || !passwordMatches(body.password)) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return NextResponse.json({ error: "管理员密码错误" }, { status: 401 });
  }
  await setAdminSession();
  return NextResponse.json({ ok: true });
}
