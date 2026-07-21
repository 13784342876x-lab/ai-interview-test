export const PHONE_LAST4_PATTERN = /^\d{4}$/;
export const PHONE_LAST4_EMPTY_ERROR = "请输入手机号后四位";
export const PHONE_LAST4_FORMAT_ERROR = "手机号后四位必须为4位数字";

export function normalizePhoneLast4Input(value: string) {
  return value.replace(/\D/g, "").slice(0, 4);
}

export function phoneLast4ValidationError(value: unknown) {
  if (value === undefined || value === null || value === "") return PHONE_LAST4_EMPTY_ERROR;
  return typeof value === "string" && PHONE_LAST4_PATTERN.test(value) ? null : PHONE_LAST4_FORMAT_ERROR;
}
