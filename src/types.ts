export type Mode = "sql" | "regex";

export type SqlDialect = "PostgreSQL" | "MySQL" | "SQLite" | "SQL Server";
export type RegexEngine = "JavaScript" | "Python" | "PCRE" | "Go";
export type Dialect = SqlDialect | RegexEngine;

export const SQL_DIALECTS: SqlDialect[] = [
  "PostgreSQL",
  "MySQL",
  "SQLite",
  "SQL Server",
];

export const REGEX_ENGINES: RegexEngine[] = [
  "JavaScript",
  "Python",
  "PCRE",
  "Go",
];

export interface BreakdownItem {
  token: string;
  detail: string;
}

export interface SynthesizedOutput {
  query: string;
  summary: string;
  breakdown: BreakdownItem[];
  caveats: string;
}

export interface HistoryEntry {
  id: string;
  timestamp: number;
  mode: Mode;
  dialect: Dialect;
  intent: string;
  context: string;
  testString?: string;
  output: SynthesizedOutput;
}

export interface PresetItem {
  label: string;
  intent: string;
  context?: string;
  testString?: string;
}

export const SQL_PRESETS: PresetItem[] = [
  {
    label: "Active users (7d)",
    intent: "Find active users from the last 7 days ordered by most recent login, including their total session count.",
    context: `CREATE TABLE users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL
);`,
  },
  {
    label: "Top revenue SKUs",
    intent: "Rank top 5 products by net revenue this month excluding refunded orders, with month-over-month percentage change.",
  },
  {
    label: "Duplicate emails",
    intent: "Detect duplicate normalized email addresses across accounts and return the oldest record ID to keep.",
  },
];

export const REGEX_PRESETS: PresetItem[] = [
  {
    label: "ISO-8601 timestamps",
    intent: "Match ISO-8601 UTC timestamps with optional milliseconds and capture date and time components.",
    context: `2026-12-06T11:19:15Z INFO auth.service login_ok
2026-12-06T11:20:03.418Z WARN db.pool connection_timeout
invalid-date 2026/12/06 11:20:03`,
    testString: `2026-12-06T11:19:15Z INFO auth.service login_ok
2026-12-06T11:20:03.418Z WARN db.pool connection_timeout
invalid-date 2026/12/06 11:20:03`,
  },
  {
    label: "Semantic versions",
    intent: "Validate SemVer 2.0 strings with major.minor.patch, optional prerelease tag, and optional build metadata.",
    testString: `1.0.0
2.14.3-beta.1
0.9.0-rc.2+build.412
v1.2.3
1.2`,
  },
  {
    label: "Log key-value pairs",
    intent: "Extract key=value pairs from structured logs where values may be unquoted words or double-quoted strings.",
    testString: `ts=1733500120 level=error service="billing-api" msg="card declined" retries=3`,
  },
];
