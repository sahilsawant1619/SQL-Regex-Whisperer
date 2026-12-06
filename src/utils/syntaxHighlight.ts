export type TokenKind =
  | "plain"
  | "keyword"
  | "function"
  | "string"
  | "number"
  | "comment"
  | "operator"
  | "punctuation"
  | "charclass"
  | "quantifier"
  | "anchor"
  | "escape"
  | "group";

export interface HighlightToken {
  text: string;
  kind: TokenKind;
}

const SQL_KEYWORDS = new Set([
  "SELECT",
  "FROM",
  "WHERE",
  "AND",
  "OR",
  "NOT",
  "IN",
  "IS",
  "NULL",
  "AS",
  "ON",
  "JOIN",
  "INNER",
  "LEFT",
  "RIGHT",
  "FULL",
  "OUTER",
  "CROSS",
  "GROUP",
  "BY",
  "HAVING",
  "ORDER",
  "ASC",
  "DESC",
  "LIMIT",
  "OFFSET",
  "TOP",
  "FETCH",
  "NEXT",
  "ROWS",
  "ONLY",
  "WITH",
  "RECURSIVE",
  "UNION",
  "ALL",
  "INTERSECT",
  "EXCEPT",
  "DISTINCT",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "EXISTS",
  "BETWEEN",
  "LIKE",
  "ILIKE",
  "SIMILAR",
  "TO",
  "OVER",
  "PARTITION",
  "WINDOW",
  "INSERT",
  "INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE",
  "CREATE",
  "TABLE",
  "ALTER",
  "DROP",
  "INDEX",
  "PRIMARY",
  "KEY",
  "REFERENCES",
  "FOREIGN",
  "DEFAULT",
  "TRUE",
  "FALSE",
  "INTERVAL",
  "CAST",
  "FILTER",
  "NULLS",
  "FIRST",
  "LAST",
  "RETURNING",
  "CONFLICT",
  "DO",
  "NOTHING",
  "USING",
]);

const SQL_FUNCTIONS = new Set([
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
  "COALESCE",
  "NULLIF",
  "NOW",
  "CURRENT_TIMESTAMP",
  "CURRENT_DATE",
  "DATE_TRUNC",
  "DATE_PART",
  "DATE_SUB",
  "DATE_ADD",
  "DATEADD",
  "DATEDIFF",
  "STRFTIME",
  "DATETIME",
  "EXTRACT",
  "LOWER",
  "UPPER",
  "TRIM",
  "SUBSTRING",
  "CONCAT",
  "LENGTH",
  "ROW_NUMBER",
  "RANK",
  "DENSE_RANK",
  "LAG",
  "LEAD",
  "FIRST_VALUE",
  "LAST_VALUE",
  "ROUND",
  "ABS",
  "FLOOR",
  "CEIL",
  "JSON_AGG",
  "JSONB_BUILD_OBJECT",
  "STRING_AGG",
  "ARRAY_AGG",
  "GETDATE",
  "ISNULL",
  "IFNULL",
]);

export function tokenizeSqlLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Single-line comment
    if (ch === "-" && line[i + 1] === "-") {
      tokens.push({ text: line.slice(i), kind: "comment" });
      break;
    }

    // String literal '...'
    if (ch === "'") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "'" && line[j + 1] === "'") {
          j += 2;
          continue;
        }
        if (line[j] === "'") {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ text: line.slice(i, j), kind: "string" });
      i = j;
      continue;
    }

    // Quoted identifier "..." or `...` or [...]
    if (ch === '"' || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length && line[j] !== quote) {
        j += 1;
      }
      if (j < line.length) j += 1;
      tokens.push({ text: line.slice(i, j), kind: "plain" });
      i = j;
      continue;
    }

    // Numbers
    if (/\d/.test(ch) && (i === 0 || !/[A-Za-z_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[\d.]/.test(line[j])) {
        j += 1;
      }
      tokens.push({ text: line.slice(i, j), kind: "number" });
      i = j;
      continue;
    }

    // Identifiers / Keywords / Functions
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) {
        j += 1;
      }
      const word = line.slice(i, j);
      const upper = word.toUpperCase();
      // Check if followed by '('
      let lookahead = j;
      while (lookahead < line.length && line[lookahead] === " ") {
        lookahead += 1;
      }
      const isCall = line[lookahead] === "(";

      if (SQL_KEYWORDS.has(upper)) {
        tokens.push({ text: word, kind: "keyword" });
      } else if (SQL_FUNCTIONS.has(upper) || isCall) {
        tokens.push({ text: word, kind: "function" });
      } else {
        tokens.push({ text: word, kind: "plain" });
      }
      i = j;
      continue;
    }

    // Operators
    if ("=<>!+-*/%|&~".includes(ch)) {
      let j = i + 1;
      while (j < line.length && "=<>!+-*/%|&~".includes(line[j])) {
        j += 1;
      }
      tokens.push({ text: line.slice(i, j), kind: "operator" });
      i = j;
      continue;
    }

    // Punctuation
    if ("(),.;:[]".includes(ch)) {
      tokens.push({ text: ch, kind: "punctuation" });
      i += 1;
      continue;
    }

    // Whitespace / other
    let j = i + 1;
    while (j < line.length && /\s/.test(line[j])) {
      j += 1;
    }
    tokens.push({ text: line.slice(i, j), kind: "plain" });
    i = j;
  }

  return tokens;
}

export function tokenizeRegexLine(pattern: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let i = 0;

  while (i < pattern.length) {
    const ch = pattern[i];

    // Escaped sequence
    if (ch === "\\") {
      if (i + 1 < pattern.length) {
        const next = pattern[i + 1];
        if ("bB".includes(next)) {
          tokens.push({ text: pattern.slice(i, i + 2), kind: "anchor" });
        } else if ("dDwWsS".includes(next)) {
          tokens.push({ text: pattern.slice(i, i + 2), kind: "charclass" });
        } else {
          tokens.push({ text: pattern.slice(i, i + 2), kind: "escape" });
        }
        i += 2;
      } else {
        tokens.push({ text: ch, kind: "escape" });
        i += 1;
      }
      continue;
    }

    // Character class [...]
    if (ch === "[") {
      let j = i + 1;
      if (j < pattern.length && pattern[j] === "^") j += 1;
      if (j < pattern.length && pattern[j] === "]") j += 1;
      while (j < pattern.length && pattern[j] !== "]") {
        if (pattern[j] === "\\" && j + 1 < pattern.length) {
          j += 2;
        } else {
          j += 1;
        }
      }
      if (j < pattern.length && pattern[j] === "]") j += 1;
      tokens.push({ text: pattern.slice(i, j), kind: "charclass" });
      i = j;
      continue;
    }

    // Quantifiers {n,m}
    if (ch === "{") {
      const closeIdx = pattern.indexOf("}", i + 1);
      if (closeIdx !== -1 && /^\{\d+(,\d*)?\}/.test(pattern.slice(i, closeIdx + 1))) {
        let end = closeIdx + 1;
        if (pattern[end] === "?" || pattern[end] === "+") end += 1;
        tokens.push({ text: pattern.slice(i, end), kind: "quantifier" });
        i = end;
        continue;
      }
    }

    // Quantifiers *, +, ?
    if (ch === "*" || ch === "+" || ch === "?") {
      let end = i + 1;
      if (pattern[end] === "?" || pattern[end] === "+") end += 1;
      tokens.push({ text: pattern.slice(i, end), kind: "quantifier" });
      i = end;
      continue;
    }

    // Anchors & Alternation
    if (ch === "^" || ch === "$" || ch === "|") {
      tokens.push({ text: ch, kind: "anchor" });
      i += 1;
      continue;
    }

    // Group delimiters
    if (ch === "(" || ch === ")") {
      if (ch === "(" && pattern[i + 1] === "?") {
        // Non-capturing / lookaround / named group prefix
        let prefixEnd = i + 2;
        if (pattern[prefixEnd] === ":" || pattern[prefixEnd] === "=" || pattern[prefixEnd] === "!") {
          prefixEnd += 1;
        } else if (pattern[prefixEnd] === "<" && (pattern[prefixEnd + 1] === "=" || pattern[prefixEnd + 1] === "!")) {
          prefixEnd += 2;
        } else if (pattern[prefixEnd] === "<") {
          const gt = pattern.indexOf(">", prefixEnd);
          if (gt !== -1) prefixEnd = gt + 1;
        } else if (pattern[prefixEnd] === "P" && pattern[prefixEnd + 1] === "<") {
          const gt = pattern.indexOf(">", prefixEnd + 1);
          if (gt !== -1) prefixEnd = gt + 1;
        }
        tokens.push({ text: pattern.slice(i, prefixEnd), kind: "group" });
        i = prefixEnd;
      } else {
        tokens.push({ text: ch, kind: "group" });
        i += 1;
      }
      continue;
    }

    // Wildcard dot
    if (ch === ".") {
      tokens.push({ text: ch, kind: "charclass" });
      i += 1;
      continue;
    }

    // Plain literal characters
    let j = i + 1;
    while (
      j < pattern.length &&
      !"\\[{(*+?^$|().".includes(pattern[j])
    ) {
      j += 1;
    }
    tokens.push({ text: pattern.slice(i, j), kind: "plain" });
    i = j;
  }

  return tokens;
}

export const TOKEN_COLOR_CLASS: Record<TokenKind, string> = {
  plain: "text-[#E5E7EB]",
  keyword: "text-[#93C5FD]",
  function: "text-[#CBD5E1]",
  string: "text-[#8FB996]",
  number: "text-[#D6B88D]",
  comment: "text-[#6B7280] italic",
  operator: "text-[#8B949E]",
  punctuation: "text-[#8B949E]",
  charclass: "text-[#93C5FD]",
  quantifier: "text-[#D6B88D]",
  anchor: "text-[#8FB996]",
  escape: "text-[#B4C6D8]",
  group: "text-[#9CA3AF]",
};
