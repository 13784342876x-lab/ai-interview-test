import { getStore, type Store } from "@netlify/blobs";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export type StorageDriver = "local" | "netlify-blobs";

export interface StorageAdapter {
  put(key: string, data: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

type BlobStore = Pick<Store, "set" | "get" | "delete">;

function safeStorageKey(key: string) {
  const normalized = key.replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || normalized.includes("../") || normalized.includes("\0")) {
    throw new Error("存储键无效");
  }
  return normalized;
}

export function uploadStorageKey(candidateId: string, storedName: string) {
  return safeStorageKey(`${candidateId}/${path.basename(storedName)}`);
}

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly root = path.join(process.cwd(), "uploads")) {}

  private resolve(key: string) {
    const normalized = safeStorageKey(key);
    const target = path.resolve(this.root, ...normalized.split("/"));
    const root = path.resolve(this.root);
    if (!target.startsWith(`${root}${path.sep}`)) throw new Error("存储路径无效");
    return target;
  }

  async put(key: string, data: Uint8Array) {
    const target = this.resolve(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data, { flag: "wx" });
  }

  async get(key: string) {
    const data = await readFile(this.resolve(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    return data ? new Uint8Array(data) : null;
  }

  async delete(key: string) {
    await unlink(this.resolve(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

export class NetlifyBlobsStorageAdapter implements StorageAdapter {
  private readonly store: BlobStore;

  constructor(store?: BlobStore) {
    this.store = store ?? getStore({
      name: "candidate-uploads",
      consistency: "strong",
      siteID: process.env.NETLIFY_SITE_ID,
      token: process.env.NETLIFY_AUTH_TOKEN,
    });
  }

  async put(key: string, data: Uint8Array) {
    const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    await this.store.set(safeStorageKey(key), bytes, { onlyIfNew: true });
  }

  async get(key: string) {
    const data = await this.store.get(safeStorageKey(key), { type: "arrayBuffer", consistency: "strong" });
    return data ? new Uint8Array(data) : null;
  }

  async delete(key: string) {
    await this.store.delete(safeStorageKey(key));
  }
}

export function storageDriver(): StorageDriver {
  const value = process.env.STORAGE_DRIVER || (process.env.NETLIFY ? "netlify-blobs" : "local");
  if (value !== "local" && value !== "netlify-blobs") throw new Error("STORAGE_DRIVER 仅支持 local 或 netlify-blobs");
  return value;
}

export function getStorageAdapter(driver = storageDriver()): StorageAdapter {
  return driver === "netlify-blobs" ? new NetlifyBlobsStorageAdapter() : new LocalStorageAdapter();
}
