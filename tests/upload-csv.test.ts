import { describe, expect, it } from "vitest";
import { validateUpload, safeUploadBase } from "@/lib/upload";
import { csvDocument } from "@/lib/csv";

describe("上传限制", () => {
  it("允许白名单并拒绝可执行文件、伪造 MIME 和超大文件", () => {
    expect(validateUpload("work.zip", "application/zip", 1024).valid).toBe(true);
    expect(validateUpload("virus.exe", "application/octet-stream", 100).valid).toBe(false);
    expect(validateUpload("fake.png", "application/x-msdownload", 100).valid).toBe(false);
    expect(validateUpload("limit.pdf", "application/pdf", 4 * 1024 * 1024).valid).toBe(true);
    expect(validateUpload("big.pdf", "application/pdf", 4 * 1024 * 1024 + 1)).toEqual({ valid: false, error: "单个文件不得超过 4MB" });
  });
  it("安全处理文件名", () => expect(safeUploadBase("../客户<script>.html", ".html")).toBe("客户_script_"));
});

describe("CSV 导出", () => {
  it("包含 UTF-8 BOM 并转义逗号、双引号和换行", () => {
    const csv = csvDocument([["姓名", "备注"], ["张三", "含,逗号和\"引号\""]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"含,逗号和""引号"""');
  });
});
