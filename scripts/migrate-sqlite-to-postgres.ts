import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient, type Prisma } from "@prisma/client";
import { getStorageAdapter, LocalStorageAdapter, storageDriver, uploadStorageKey } from "@/lib/storage";

const root = process.cwd();
const sourcePath = path.resolve(process.env.SQLITE_SOURCE_PATH || path.join(root, "prisma", "dev.db"));
const targetUrl = process.env.DATABASE_URL || "";

if (!/^(postgres(?:ql)?|prisma\+postgres):\/\//.test(targetUrl)) {
  throw new Error("DATABASE_URL 必须指向目标 PostgreSQL，拒绝执行迁移");
}

async function fileHash(file: string) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

const beforeHash = await fileHash(sourcePath);
process.env.SQLITE_SOURCE_URL = `file:${sourcePath.replace(/\\/g, "/")}`;
const require = createRequire(import.meta.url);
const sourceClientPath = path.join(root, ".generated", "sqlite-source-client");
const { PrismaClient: SQLitePrismaClient } = require(sourceClientPath) as { PrismaClient: new () => any };
const source = new SQLitePrismaClient();
const target = new PrismaClient();

function sameValue(left: unknown, right: unknown) {
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime();
  return left === right;
}

function verifyRows(label: string, sourceRows: any[], targetRows: any[], keys: string[]) {
  const targetById = new Map(targetRows.map((row) => [row.id, row]));
  for (const sourceRow of sourceRows) {
    const targetRow = targetById.get(sourceRow.id);
    if (!targetRow) throw new Error(`${label} 缺少记录：${sourceRow.id}`);
    for (const key of keys) {
      if (!sameValue(sourceRow[key], targetRow[key])) throw new Error(`${label} 关键字段不一致：${sourceRow.id}.${key}`);
    }
  }
}

async function migrateAttachments(uploads: any[]) {
  if (uploads.length === 0) return;
  if (storageDriver() !== "netlify-blobs") {
    throw new Error("检测到附件元数据。请设置 STORAGE_DRIVER=netlify-blobs 后重新执行，以同步附件内容");
  }
  const local = new LocalStorageAdapter(path.resolve(process.env.LOCAL_UPLOADS_DIR || path.join(root, "uploads")));
  const remote = getStorageAdapter("netlify-blobs");
  for (const upload of uploads) {
    const key = uploadStorageKey(upload.candidateId, upload.storedName);
    const data = await local.get(key);
    if (!data) throw new Error(`本地附件缺失：${key}`);
    await remote.put(key, data);
    const stored = await remote.get(key);
    if (!stored || stored.byteLength !== upload.size) throw new Error(`附件迁移核验失败：${key}`);
  }
}

try {
  await target.$queryRaw`SELECT 1`;
  const [questions, candidates, answers, grades, uploads] = await Promise.all([
    source.question.findMany(),
    source.candidate.findMany(),
    source.answer.findMany(),
    source.grade.findMany(),
    source.upload.findMany(),
  ]);

  await target.$transaction(async (tx: Prisma.TransactionClient) => {
    for (const row of questions) await tx.question.upsert({ where: { id: row.id }, update: {}, create: row });
    for (const row of candidates) await tx.candidate.upsert({ where: { id: row.id }, update: {}, create: row });
    for (const row of answers) await tx.answer.upsert({ where: { id: row.id }, update: {}, create: row });
    for (const row of grades) await tx.grade.upsert({ where: { id: row.id }, update: {}, create: row });
    for (const row of uploads) await tx.upload.upsert({ where: { id: row.id }, update: {}, create: row });
  }, { maxWait: 10_000, timeout: 120_000 });

  const [targetQuestions, targetCandidates, targetAnswers, targetGrades, targetUploads] = await Promise.all([
    target.question.findMany({ where: { id: { in: questions.map((row: any) => row.id) } } }),
    target.candidate.findMany({ where: { id: { in: candidates.map((row: any) => row.id) } } }),
    target.answer.findMany({ where: { id: { in: answers.map((row: any) => row.id) } } }),
    target.grade.findMany({ where: { id: { in: grades.map((row: any) => row.id) } } }),
    target.upload.findMany({ where: { id: { in: uploads.map((row: any) => row.id) } } }),
  ]);

  verifyRows("Question", questions, targetQuestions, ["type", "section", "order", "score", "prompt"]);
  verifyRows("Candidate", candidates, targetCandidates, ["name", "identifier", "examVersion", "status", "startedAt", "expiresAt", "submittedAt"]);
  verifyRows("Answer", answers, targetAnswers, ["candidateId", "questionId", "value", "score"]);
  verifyRows("Grade", grades, targetGrades, ["candidateId", "module", "score", "breakdown"]);
  verifyRows("Upload", uploads, targetUploads, ["candidateId", "storedName", "originalName", "mimeType", "size"]);
  await migrateAttachments(uploads);

  const afterHash = await fileHash(sourcePath);
  if (beforeHash !== afterHash) throw new Error("源 SQLite 文件发生变化，迁移已中止");
  console.log(JSON.stringify({
    verified: true,
    sourceReadOnly: true,
    counts: {
      questions: questions.length,
      candidates: candidates.length,
      answers: answers.length,
      grades: grades.length,
      uploads: uploads.length,
    },
  }, null, 2));
} finally {
  await Promise.allSettled([source.$disconnect(), target.$disconnect()]);
}
