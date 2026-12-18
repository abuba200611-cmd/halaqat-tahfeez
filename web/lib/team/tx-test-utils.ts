import { vi } from "vitest";

/* عميل pg وهمي لاختبارات الترانزاكشن: يلتقط (نص، معاملات) ويردّ بحسب دالة الرد. */

export type Call = { text: string; params: unknown[] };
export type Reply = { rows: Record<string, unknown>[]; rowCount?: number } | undefined;

export function fakePool(reply: (text: string, params: unknown[]) => Reply | Promise<Reply>) {
  const calls: Call[] = [];
  const release = vi.fn();
  const client = {
    query: vi.fn(async (rawText: string, params: unknown[] = []) => {
      const text = rawText.replace(/\s+/g, " ").trim();
      calls.push({ text, params });
      const res = await reply(text, params);
      return res ?? { rows: [], rowCount: 0 };
    }),
    release,
  };
  const pool = {
    connect: vi.fn(async () => client),
    query: client.query,
  };
  return { pool, client, calls, release };
}

export const sqlText = (call: unknown[]) => (call[0] as readonly string[]).join("?").replace(/\s+/g, " ").trim();
