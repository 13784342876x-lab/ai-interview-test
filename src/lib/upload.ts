import path from "node:path";
import { ALLOWED_UPLOADS, MAX_UPLOAD_SIZE } from "@/lib/constants";

export function validateUpload(name: string, mimeType: string, size: number) {
  if (size <= 0 || size > MAX_UPLOAD_SIZE) return { valid: false, error: "单个文件必须小于 20MB" };
  const ext = path.extname(name).toLowerCase() as keyof typeof ALLOWED_UPLOADS;
  const types = ALLOWED_UPLOADS[ext] as readonly string[] | undefined;
  if (!types || !types.includes(mimeType)) return { valid: false, error: "仅支持 ZIP、HTML、PDF、PNG、JPG 文件" };
  return { valid: true, ext };
}

export function safeUploadBase(name: string, ext: string) {
  return path.basename(name, ext).replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "_").slice(0, 60) || "file";
}
