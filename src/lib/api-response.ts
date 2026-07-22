import { NextResponse } from "next/server";

export function serviceUnavailable(message = "服务暂时不可用，请稍后重试") {
  return NextResponse.json({ error: message }, { status: 503 });
}
