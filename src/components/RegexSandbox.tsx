import { useMemo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import type { RegexEngine } from "../types";

interface RegexSandboxProps {
  pattern: string;
  engine: RegexEngine;
  testString: string;
  onTestStringChange: (value: string) => void;
  flags: string;
  onFlagsChange: (flags: string) => void;
}

interface MatchSegment {
  text: string;
  isMatch: boolean;
  matchIndex?: number;
}

interface EvalResult {
  error: string | null;
  matchCount: number;
  segments: MatchSegment[];
  matches: Array<{ value: string; index: number; groups: string[] }>;
}

const FLAG_OPTIONS: Array<{ flag: string; label: string; title: string }> = [
  { flag: "g", label: "g", title: "Global match" },
  { flag: "i", label: "i", title: "Case insensitive" },
  { flag: "m", label: "m", title: "Multiline (^ and $ match line boundaries)" },
  { flag: "s", label: "s", title: "DotAll (. matches newlines)" },
];

export function RegexSandbox({
  pattern,
  engine,
  testString,
  onTestStringChange,
  flags,
  onFlagsChange,
}: RegexSandboxProps) {
  const toggleFlag = (flag: string) => {
    if (flags.includes(flag)) {
      onFlagsChange(flags.replace(flag, ""));
    } else {
      const ordered = ["g", "i", "m", "s"]
        .filter((f) => f === flag || flags.includes(f))
        .join("");
      onFlagsChange(ordered);
    }
  };

  const evalResult: EvalResult = useMemo(() => {
    if (!pattern) {
      return {
        error: null,
        matchCount: 0,
        segments: testString ? [{ text: testString, isMatch: false }] : [],
        matches: [],
      };
    }

    let regex: RegExp;
    try {
      regex = new RegExp(pattern, flags);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Unable to compile pattern in JS RegExp.";
      return {
        error:
          engine !== "JavaScript"
            ? `${msg} (Live preview executes using native JavaScript RegExp; ${engine}-specific syntax may differ.)`
            : msg,
        matchCount: 0,
        segments: testString ? [{ text: testString, isMatch: false }] : [],
        matches: [],
      };
    }

    if (!testString) {
      return {
        error: null,
        matchCount: 0,
        segments: [],
        matches: [],
      };
    }

    const matches: Array<{ value: string; index: number; groups: string[] }> = [];
    const segments: MatchSegment[] = [];

    if (flags.includes("g")) {
      let lastCursor = 0;
      let iterations = 0;
      const maxMatches = 500;

      while (iterations < maxMatches) {
        const match = regex.exec(testString);
        if (!match) break;

        const start = match.index;
        const matchedText = match[0];
        const end = start + matchedText.length;

        if (start > lastCursor) {
          segments.push({
            text: testString.slice(lastCursor, start),
            isMatch: false,
          });
        }

        if (matchedText.length > 0) {
          segments.push({
            text: matchedText,
            isMatch: true,
            matchIndex: matches.length,
          });
        }

        matches.push({
          value: matchedText,
          index: start,
          groups: match.slice(1).map((g) => g ?? ""),
        });

        lastCursor = end;
        iterations += 1;

        if (matchedText.length === 0) {
          if (regex.lastIndex >= testString.length) break;
          regex.lastIndex += 1;
        }
      }

      if (lastCursor < testString.length) {
        segments.push({
          text: testString.slice(lastCursor),
          isMatch: false,
        });
      }
    } else {
      const match = regex.exec(testString);
      if (match) {
        const start = match.index;
        const matchedText = match[0];
        const end = start + matchedText.length;

        if (start > 0) {
          segments.push({ text: testString.slice(0, start), isMatch: false });
        }
        if (matchedText.length > 0) {
          segments.push({ text: matchedText, isMatch: true, matchIndex: 0 });
        }
        if (end < testString.length) {
          segments.push({ text: testString.slice(end), isMatch: false });
        }

        matches.push({
          value: matchedText,
          index: start,
          groups: match.slice(1).map((g) => g ?? ""),
        });
      } else {
        segments.push({ text: testString, isMatch: false });
      }
    }

    return {
      error: null,
      matchCount: matches.length,
      segments,
      matches,
    };
  }, [pattern, flags, testString, engine]);

  const renderHighlightedPreview = (): ReactNode => {
    if (!testString) {
      return (
        <span className="text-[#8B949E]/60">
          Enter sample text above to preview live matches.
        </span>
      );
    }

    return evalResult.segments.map((seg, idx) =>
      seg.isMatch ? (
        <mark
          key={idx}
          className="bg-[#3B82F6]/22 text-[#F3F4F6] border-b border-[#3B82F6] rounded-[2px] px-[1px]"
        >
          {seg.text}
        </mark>
      ) : (
        <span key={idx}>{seg.text}</span>
      )
    );
  };

  return (
    <section className="border border-[#22262C] bg-[#121417] rounded-md overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 border-b border-[#22262C]">
        <div className="flex items-center gap-3">
          <h3 className="text-xs font-medium text-[#F3F4F6]">Live Regex Sandbox</h3>
          <span className="text-xs font-mono text-[#8B949E] tabular-nums">
            {evalResult.error
              ? "Compilation warning"
              : `${evalResult.matchCount} ${
                  evalResult.matchCount === 1 ? "match" : "matches"
                }`}
          </span>
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Regex flags"
        >
          <span className="text-[11px] font-mono text-[#8B949E] mr-1.5">Flags</span>
          {FLAG_OPTIONS.map((opt) => {
            const active = flags.includes(opt.flag);
            return (
              <button
                key={opt.flag}
                type="button"
                title={opt.title}
                onClick={() => toggleFlag(opt.flag)}
                className={`px-2 py-0.5 text-xs font-mono rounded border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer ${
                  active
                    ? "bg-[#E5E7EB] text-[#0B0C0E] border-[#E5E7EB] font-medium"
                    : "bg-[#0B0C0E] text-[#8B949E] border-[#22262C] hover:text-[#F3F4F6]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {evalResult.error && (
          <div className="flex items-start gap-2.5 px-3 py-2.5 rounded border border-[#D97706]/40 bg-[#0B0C0E] text-xs text-[#F3F4F6]">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <span className="font-mono leading-relaxed">{evalResult.error}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="regex-test-string"
            className="block text-xs font-medium text-[#8B949E] mb-1.5"
          >
            Test String
          </label>
          <textarea
            id="regex-test-string"
            value={testString}
            onChange={(e) => onTestStringChange(e.target.value)}
            rows={3}
            spellCheck={false}
            placeholder="Paste sample text or log lines to match against..."
            className="w-full px-3 py-2 bg-[#0B0C0E] border border-[#22262C] focus:border-[#3B82F6] focus:outline-none rounded text-[13px] font-mono text-[#F3F4F6] placeholder:text-[#8B949E]/60 leading-relaxed resize-y"
          />
        </div>

        <div>
          <div className="text-xs font-medium text-[#8B949E] mb-1.5">
            Highlighted Matches
          </div>
          <div className="min-h-[56px] max-h-48 overflow-y-auto px-3 py-2 bg-[#0D0F12] border border-[#22262C] rounded font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all text-[#CBD5E1]">
            {renderHighlightedPreview()}
          </div>
        </div>

        {evalResult.matches.length > 0 &&
          evalResult.matches.some((m) => m.groups.some((g) => g.length > 0)) && (
            <div className="pt-1">
              <div className="text-xs font-medium text-[#8B949E] mb-1.5">
                Captured Groups
              </div>
              <div className="border border-[#22262C] bg-[#0D0F12] rounded divide-y divide-[#22262C] max-h-36 overflow-y-auto">
                {evalResult.matches.slice(0, 10).map((m, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-1.5 text-xs font-mono"
                  >
                    <span className="text-[#8B949E] tabular-nums">
                      #{idx + 1} @{m.index}
                    </span>
                    <span className="text-[#F3F4F6]">{m.value || '""'}</span>
                    {m.groups.length > 0 && (
                      <span className="text-[#8B949E]">
                        [{m.groups.map((g, gIdx) => `$${gIdx + 1}: "${g}"`).join(", ")}]
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
      </div>
    </section>
  );
}
