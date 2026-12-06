import { GoogleGenAI, Type } from "@google/genai";

const SQL_DIALECTS = new Set(["PostgreSQL", "MySQL", "SQLite", "SQL Server"]);
const REGEX_ENGINES = new Set(["JavaScript", "Python", "PCRE", "Go"]);

export interface GenerateRequestBody {
  mode?: unknown;
  dialect?: unknown;
  intent?: unknown;
  context?: unknown;
}

export interface BreakdownItem {
  token: string;
  detail: string;
}

export interface SynthesizedResult {
  query: string;
  summary: string;
  breakdown: BreakdownItem[];
  caveats: string;
}

export interface SynthesizeOutcome {
  status: number;
  body: SynthesizedResult | { error: string };
}

function buildSystemInstruction(mode: "sql" | "regex", dialect: string): string {
  if (mode === "sql") {
    return [
      `You are a senior database systems engineer specializing in ${dialect}.`,
      "Synthesize a clean, idiomatic, production-ready SQL query from the user's natural language intent.",
      "The user's intent may be written in English, Hindi (Devanagari script), or Romanized Hindi/Hinglish. Understand any of these fluently, and output all explanations (`summary`, `breakdown`, `caveats`) in crisp, concise technical English.",
      `Follow strict ${dialect} syntax, quoting conventions, date/time functions, and parameter/identifier idioms.`,
      "Format `query` with clean indentation and line breaks (no markdown code fences like ```sql).",
      "If table schema or sample DDL context is provided, strictly reference the exact table and column names from that schema. If no schema is provided, infer sensible, conventional table/column names and note any assumptions in `caveats`.",
      "Keep `summary` to a single crisp technical sentence.",
      "In `breakdown`, list each major SQL clause or expression in order (`token` = exact SQL clause/fragment, `detail` = clear plain-English explanation).",
      "In `caveats`, provide concise, actionable indexing, performance, NULL-handling, or dialect-specific notes.",
    ].join("\n");
  }

  return [
    `You are a senior compiler and systems engineer specializing in ${dialect} regular expressions.`,
    `Synthesize a clean, accurate, production-ready regular expression for the ${dialect} regex engine from the user's natural language intent.`,
    "The user's intent may be written in English, Hindi (Devanagari script), or Romanized Hindi/Hinglish. Understand any of these fluently, and output all explanations (`summary`, `breakdown`, `caveats`) in crisp, concise technical English.",
    "Output ONLY the raw pattern string in `query` WITHOUT surrounding slash delimiters (`/.../`) or code fences, so it can be directly tested or pasted.",
    `Ensure every token, group, anchor, character class, and quantifier is valid in ${dialect}.`,
    "If sample input or log lines are provided in the context, ensure the pattern accurately handles those examples and avoids unintended false positives.",
    "Keep `summary` to a single crisp technical sentence.",
    "In `breakdown`, decompose the pattern token-by-token or group-by-group (`token` = exact regex token/subpattern, `detail` = clear plain-English explanation).",
    "In `caveats`, note backtracking/ReDoS risks, engine-specific behavior (such as lookbehind or named group differences), or edge cases.",
  ].join("\n");
}

export async function synthesizeQuery(
  rawBody: GenerateRequestBody
): Promise<SynthesizeOutcome> {
  const mode = rawBody.mode;
  const dialect = typeof rawBody.dialect === "string" ? rawBody.dialect.trim() : "";
  const intent = typeof rawBody.intent === "string" ? rawBody.intent.trim() : "";
  const context = typeof rawBody.context === "string" ? rawBody.context.trim() : "";

  if (mode !== "sql" && mode !== "regex") {
    return { status: 400, body: { error: "Invalid mode. Expected 'sql' or 'regex'." } };
  }

  if (mode === "sql" && !SQL_DIALECTS.has(dialect)) {
    return { status: 400, body: { error: "Unsupported SQL dialect selected." } };
  }

  if (mode === "regex" && !REGEX_ENGINES.has(dialect)) {
    return { status: 400, body: { error: "Unsupported Regex engine selected." } };
  }

  if (!intent) {
    return { status: 400, body: { error: "Please enter a query or pattern description." } };
  }

  if (intent.length > 4000) {
    return { status: 400, body: { error: "Intent description exceeds 4,000 characters." } };
  }

  if (context.length > 16000) {
    return {
      status: 400,
      body: { error: "Schema or sample context exceeds 16,000 characters." },
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      status: 500,
      body: {
        error: "Gemini API key is not configured on the server. Set GEMINI_API_KEY in environment variables.",
      },
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const userPromptParts = [
    `Mode: ${mode.toUpperCase()}`,
    `Target ${mode === "sql" ? "Dialect" : "Engine"}: ${dialect}`,
    `Intent:\n${intent}`,
  ];

  if (context) {
    userPromptParts.push(
      `${mode === "sql" ? "Table Schema / Context" : "Sample Input / Log Lines"}:\n${context}`
    );
  }

  const modelSequence = [
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
    "gemini-3.1-flash-lite",
  ];
  const backoffMs = [400, 800];

  const isTransientError = (status: number, message: string): boolean => {
    if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
      return true;
    }
    const lower = message.toLowerCase();
    return (
      lower.includes("high demand") ||
      lower.includes("unavailable") ||
      lower.includes("resource_exhausted") ||
      lower.includes("temporarily") ||
      lower.includes("overloaded") ||
      lower.includes("timeout")
    );
  };

  let lastError: unknown = null;

  for (let attempt = 0; attempt < modelSequence.length; attempt += 1) {
    const model = modelSequence[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: userPromptParts.join("\n\n"),
        config: {
          systemInstruction: buildSystemInstruction(mode, dialect),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              query: {
                type: Type.STRING,
                description:
                  mode === "sql"
                    ? "Cleanly formatted, production-ready SQL query without markdown fences."
                    : "Clean, raw regular expression pattern without surrounding / delimiters or markdown fences.",
              },
              summary: {
                type: Type.STRING,
                description:
                  "A concise 1-sentence technical summary of what the query or regex does.",
              },
              breakdown: {
                type: Type.ARRAY,
                description:
                  "Ordered breakdown mapping each SQL clause or Regex token to its plain-English explanation.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    token: {
                      type: Type.STRING,
                      description: "The SQL clause, keyword expression, or Regex token/group.",
                    },
                    detail: {
                      type: Type.STRING,
                      description:
                        "Clear plain-English technical explanation of this token or clause.",
                    },
                  },
                  required: ["token", "detail"],
                },
              },
              caveats: {
                type: Type.STRING,
                description:
                  "Important indexing, performance, engine compatibility, or edge-case notes.",
              },
            },
            required: ["query", "summary", "breakdown", "caveats"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        return {
          status: 502,
          body: { error: "Model returned an empty response. Please try again." },
        };
      }

      const parsed = JSON.parse(rawText) as SynthesizedResult;
      if (
        typeof parsed.query !== "string" ||
        typeof parsed.summary !== "string" ||
        !Array.isArray(parsed.breakdown) ||
        typeof parsed.caveats !== "string"
      ) {
        return {
          status: 502,
          body: { error: "Model response did not match the expected structure." },
        };
      }

      const normalized: SynthesizedResult = {
        query: parsed.query.trim(),
        summary: parsed.summary.trim(),
        breakdown: parsed.breakdown
          .filter(
            (item): item is BreakdownItem =>
              Boolean(item) && typeof item.token === "string" && typeof item.detail === "string"
          )
          .map((item) => ({
            token: item.token.trim(),
            detail: item.detail.trim(),
          })),
        caveats: parsed.caveats.trim(),
      };

      return { status: 200, body: normalized };
    } catch (err: unknown) {
      lastError = err;
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === "number" ? errorObj.status : 500;
      const message = errorObj?.message || "";

      if (attempt < modelSequence.length - 1 && isTransientError(status, message)) {
        await new Promise((resolve) => setTimeout(resolve, backoffMs[attempt]));
        continue;
      }
      break;
    }
  }

  const errorObj = lastError as { status?: number; message?: string };
  const status = typeof errorObj?.status === "number" ? errorObj.status : 500;
  let rawMessage = errorObj?.message || "Failed to synthesize output from Gemini.";

  try {
    const parsedErr = JSON.parse(rawMessage) as { error?: { message?: string } };
    if (parsedErr?.error?.message) {
      rawMessage = parsedErr.error.message;
    }
  } catch {
    // Keep rawMessage as-is when not JSON
  }

  if (status === 400 || rawMessage.includes("API_KEY_INVALID")) {
    return {
      status: 400,
      body: {
        error: "Invalid request or Gemini API key. Check your GEMINI_API_KEY configuration.",
      },
    };
  }
  if (status === 403 || rawMessage.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      body: {
        error: "Permission denied by Gemini API. Verify your GEMINI_API_KEY configuration.",
      },
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      body: {
        error: "Rate limit or quota exceeded on Gemini API. Please retry shortly.",
      },
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    body: { error: rawMessage },
  };
}
