import type { IncomingMessage, ServerResponse } from "node:http";
import { synthesizeQuery, type GenerateRequestBody } from "../lib/synthesize.ts";

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

async function readJsonBody(req: VercelRequest): Promise<GenerateRequestBody> {
  if (req.body && typeof req.body === "object") {
    return req.body as GenerateRequestBody;
  }
  if (typeof req.body === "string") {
    return (req.body ? JSON.parse(req.body) : {}) as GenerateRequestBody;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as GenerateRequestBody;
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }

  let body: GenerateRequestBody;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON request body." });
  }

  const outcome = await synthesizeQuery(body);
  return sendJson(res, outcome.status, outcome.body);
}
