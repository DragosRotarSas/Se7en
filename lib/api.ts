import type en from "../messages/en.json";
import type ro from "../messages/ro.json";

type ErrorCode = keyof typeof en.errors & keyof typeof ro.errors;

export class Problem extends Error {
  constructor(readonly code: ErrorCode, readonly status = 400) {
    super(code);
  }
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(error: unknown) {
  const problem = error instanceof Problem ? error : new Problem("unavailable", 503);
  return json({ error: problem.code }, problem.status);
}

export async function readBody(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new Problem("invalidRequest");
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Problem("invalidRequest");
  return data as Record<string, unknown>;
}
