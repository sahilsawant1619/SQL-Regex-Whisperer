import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  History,
  Loader2,
  Plus,
  Terminal,
} from "lucide-react";
import { CodeOutputBlock } from "./components/CodeOutputBlock";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { RegexSandbox } from "./components/RegexSandbox";
import {
  REGEX_ENGINES,
  REGEX_PRESETS,
  SQL_DIALECTS,
  SQL_PRESETS,
  type Dialect,
  type HistoryEntry,
  type Mode,
  type PresetItem,
  type RegexEngine,
  type SqlDialect,
  type SynthesizedOutput,
} from "./types";

const HISTORY_STORAGE_KEY = "sql_regex_whisperer_history_v1";
const MAX_HISTORY_ENTRIES = 30;

function loadInitialHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [mode, setMode] = useState<Mode>("sql");
  const [sqlDialect, setSqlDialect] = useState<SqlDialect>("PostgreSQL");
  const [regexEngine, setRegexEngine] = useState<RegexEngine>("JavaScript");

  const [intent, setIntent] = useState("");
  const [context, setContext] = useState("");
  const [contextOpen, setContextOpen] = useState(false);

  const [testString, setTestString] = useState("");
  const [regexFlags, setRegexFlags] = useState("g");
  const [manualPattern, setManualPattern] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<SynthesizedOutput | null>(null);
  const [outputMeta, setOutputMeta] = useState<{ mode: Mode; dialect: Dialect } | null>(
    null
  );

  const [history, setHistory] = useState<HistoryEntry[]>(loadInitialHistory);
  const [historyOpen, setHistoryOpen] = useState(false);

  const activeDialect: Dialect = mode === "sql" ? sqlDialect : regexEngine;
  const dialectOptions: Dialect[] = mode === "sql" ? SQL_DIALECTS : REGEX_ENGINES;
  const presets = mode === "sql" ? SQL_PRESETS : REGEX_PRESETS;

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore quota or storage restrictions
    }
  }, [history]);

  const handleModeSwitch = (nextMode: Mode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError(null);
  };

  const handleDialectSelect = (selected: Dialect) => {
    if (mode === "sql") {
      setSqlDialect(selected as SqlDialect);
    } else {
      setRegexEngine(selected as RegexEngine);
    }
  };

  const handlePresetClick = (preset: PresetItem) => {
    setIntent(preset.intent);
    setError(null);
    if (preset.context) {
      setContext(preset.context);
      setContextOpen(true);
    } else {
      setContext("");
    }
    if (mode === "regex" && preset.testString) {
      setTestString(preset.testString);
    }
  };

  const handleGenerate = useCallback(async () => {
    const trimmedIntent = intent.trim();
    if (!trimmedIntent || loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          dialect: activeDialect,
          intent: trimmedIntent,
          context: context.trim(),
        }),
      });

      const rawText = await response.text();
      let payload: (SynthesizedOutput & { error?: string }) | null = null;
      try {
        payload = JSON.parse(rawText) as SynthesizedOutput & { error?: string };
      } catch {
        if (rawText.trimStart().startsWith("<")) {
          throw new Error(
            `Received an HTML page instead of JSON (HTTP ${response.status}). Please reload the preview and try again.`
          );
        }
        throw new Error(
          `Invalid server response (HTTP ${response.status}): ${rawText.slice(0, 160)}`
        );
      }

      if (!response.ok) {
        throw new Error(
          payload?.error || `Request failed with status ${response.status}.`
        );
      }

      if (!payload || typeof payload.query !== "string") {
        throw new Error("Server returned an incomplete synthesis payload.");
      }

      setOutput(payload);
      setOutputMeta({ mode, dialect: activeDialect });

      if (mode === "regex" && !testString.trim() && context.trim()) {
        setTestString(context.trim());
      }

      const newEntry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: Date.now(),
        mode,
        dialect: activeDialect,
        intent: trimmedIntent,
        context: context.trim(),
        testString: mode === "regex" ? testString || context.trim() : undefined,
        output: payload,
      };

      setHistory((prev) => [newEntry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Unexpected error while synthesizing output.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [activeDialect, context, intent, loading, mode, testString]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        if (intent.trim() && !loading) {
          e.preventDefault();
          void handleGenerate();
        }
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [handleGenerate, intent, loading]);

  const handleSelectHistory = (entry: HistoryEntry) => {
    setMode(entry.mode);
    if (entry.mode === "sql") {
      setSqlDialect(entry.dialect as SqlDialect);
    } else {
      setRegexEngine(entry.dialect as RegexEngine);
    }
    setIntent(entry.intent);
    setContext(entry.context);
    setContextOpen(Boolean(entry.context));
    if (entry.testString !== undefined) {
      setTestString(entry.testString);
    }
    setOutput(entry.output);
    setOutputMeta({ mode: entry.mode, dialect: entry.dialect });
    setError(null);
    setHistoryOpen(false);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  const displayedMode = outputMeta?.mode ?? mode;
  const displayedDialect = outputMeta?.dialect ?? activeDialect;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0C0E] text-[#F3F4F6] lg:overflow-hidden">
      {/* Top Utility Bar (48px) */}
      <header className="h-12 shrink-0 px-4 border-b border-[#22262C] bg-[#0B0C0E] flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="text-sm font-semibold tracking-tight text-[#F3F4F6] whitespace-nowrap shrink-0">
            SQL &amp; Regex Whisperer
          </span>
          <span className="text-xs font-mono text-[#8B949E] whitespace-nowrap shrink-0">
            v1.0
          </span>
        </div>

        <div
          className="flex items-center p-0.5 bg-[#121417] border border-[#22262C] rounded-md shrink-0"
          role="tablist"
          aria-label="Synthesis mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "sql"}
            onClick={() => handleModeSwitch("sql")}
            className={`px-3 py-1 text-xs font-medium rounded-[4px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer ${
              mode === "sql"
                ? "bg-[#E5E7EB] text-[#0B0C0E]"
                : "text-[#8B949E] hover:text-[#F3F4F6]"
            }`}
          >
            SQL
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "regex"}
            onClick={() => handleModeSwitch("regex")}
            className={`px-3 py-1 text-xs font-medium rounded-[4px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer ${
              mode === "regex"
                ? "bg-[#E5E7EB] text-[#0B0C0E]"
                : "text-[#8B949E] hover:text-[#F3F4F6]"
            }`}
          >
            Regex
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline-block text-xs font-mono text-[#8B949E] whitespace-nowrap">
            ⌘ + Enter to run
          </span>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#F3F4F6] bg-[#121417] hover:bg-[#1B1F24] border border-[#22262C] rounded transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-[#8B949E]" />
            <span>History</span>
            {history.length > 0 && (
              <span className="text-[#8B949E] font-mono tabular-nums">
                · {history.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left Pane — Query Specification (45%) */}
        <section
          aria-label="Query specification"
          className="w-full lg:w-[45%] flex flex-col border-b lg:border-b-0 lg:border-r border-[#22262C] bg-[#0B0C0E] min-h-0"
        >
          {/* Dialect / Engine Tab Strip */}
          <div
            className="px-4 border-b border-[#22262C] flex items-center gap-1 overflow-x-auto shrink-0"
            role="tablist"
            aria-label={mode === "sql" ? "SQL dialect" : "Regex engine"}
          >
            {dialectOptions.map((item) => {
              const active = item === activeDialect;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleDialectSelect(item)}
                  className={`relative px-2.5 py-2.5 text-xs font-mono whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer ${
                    active
                      ? "text-[#F3F4F6] font-medium"
                      : "text-[#8B949E] hover:text-[#F3F4F6]"
                  }`}
                >
                  {item}
                  {active && (
                    <span
                      className="absolute inset-x-2 bottom-0 h-[2px] bg-[#E5E7EB]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Left Pane Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="intent-input"
                  className="text-xs font-medium text-[#8B949E]"
                >
                  {mode === "sql" ? "Query Intent" : "Pattern Intent"}
                </label>
                {intent && (
                  <button
                    type="button"
                    onClick={() => {
                      setIntent("");
                      setError(null);
                    }}
                    className="text-xs text-[#8B949E] hover:text-[#F3F4F6] transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                id="intent-input"
                value={intent}
                onChange={(e) => setIntent(e.target.value)}
                rows={6}
                placeholder="Describe the query or pattern in English or Hindi (e.g., 'Find active users from the last 7 days')..."
                className="w-full px-3.5 py-3 bg-[#121417] border border-[#22262C] focus:border-[#3B82F6] focus:outline-none rounded-md font-mono text-[13px] leading-relaxed text-[#F3F4F6] placeholder:text-[#8B949E]/65 resize-y min-h-[140px]"
              />
            </div>

            {/* Presets Row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <span className="text-[#8B949E]">Presets:</span>
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className="text-[#8B949E] hover:text-[#F3F4F6] underline decoration-[#22262C] hover:decoration-[#8B949E] underline-offset-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] rounded cursor-pointer whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Schema / Context Accordion */}
            <div className="border-t border-[#22262C] pt-4">
              <button
                type="button"
                onClick={() => setContextOpen((prev) => !prev)}
                aria-expanded={contextOpen}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#8B949E] hover:text-[#F3F4F6] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] rounded cursor-pointer"
              >
                {contextOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Add Table Schema or Sample Input</span>
                {context.trim() && !contextOpen && (
                  <span className="text-[#8B949E]">· attached</span>
                )}
              </button>

              {contextOpen && (
                <div className="mt-2.5">
                  <textarea
                    id="context-input"
                    value={context}
                    onChange={(e) => setContext(e.target.value)}
                    rows={6}
                    spellCheck={false}
                    placeholder={
                      mode === "sql"
                        ? "CREATE TABLE users (\n  id UUID PRIMARY KEY,\n  email TEXT NOT NULL,\n  last_seen_at TIMESTAMPTZ\n);"
                        : "Paste sample log lines, strings that should match, or edge cases to exclude..."
                    }
                    className="w-full px-3.5 py-2.5 bg-[#121417] border border-[#22262C] focus:border-[#3B82F6] focus:outline-none rounded-md font-mono text-xs leading-relaxed text-[#F3F4F6] placeholder:text-[#8B949E]/55 resize-y min-h-[120px]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Left Pane Footer Bar */}
          <div className="px-4 py-3 border-t border-[#22262C] bg-[#121417]/60 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs font-mono text-[#8B949E] truncate">
              {mode === "sql" ? "Dialect" : "Engine"}: {activeDialect}
            </span>

            <button
              type="button"
              disabled={!intent.trim() || loading}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded bg-[#E5E7EB] text-[#0B0C0E] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{loading ? "Synthesizing..." : "Generate Query"}</span>
            </button>
          </div>
        </section>

        {/* Right Pane — Synthesized Output (55%) */}
        <section
          aria-label="Synthesized output"
          className="w-full lg:w-[55%] flex-1 lg:flex-none overflow-y-auto bg-[#0B0C0E] p-4 lg:p-6"
        >
          <div className="max-w-3xl mx-auto space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 px-3.5 py-3 rounded-md border border-[#EF4444]/40 bg-[#121417] text-xs text-[#F3F4F6]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 leading-relaxed min-w-0">
                    <p className="font-medium text-[#F3F4F6]">Synthesis failed</p>
                    <p className="text-[#8B949E] font-mono break-words">{error}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {history.length > 0 && !output && (
                    <button
                      type="button"
                      onClick={() => handleSelectHistory(history[0])}
                      className="px-2.5 py-1 text-xs font-medium rounded bg-[#181B20] hover:bg-[#22262C] text-[#8B949E] hover:text-[#F3F4F6] border border-[#22262C] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Load last saved
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={loading || !intent.trim()}
                    onClick={() => void handleGenerate()}
                    className="px-2.5 py-1 text-xs font-medium rounded bg-[#181B20] hover:bg-[#22262C] text-[#F3F4F6] border border-[#22262C] transition-colors duration-150 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {loading && !output && (
              <div className="space-y-4" aria-busy="true" aria-label="Synthesizing output">
                <div className="h-4 w-3/4 bg-[#121417] border border-[#22262C] rounded animate-pulse" />
                <div className="h-40 bg-[#0D0F12] border border-[#22262C] rounded-md animate-pulse" />
                <div className="h-32 bg-[#121417] border border-[#22262C] rounded-md animate-pulse" />
              </div>
            )}

            {!loading && !output && (
              <div className="border border-[#22262C] bg-[#121417] rounded-md p-6 lg:p-8 space-y-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-mono text-[#8B949E]">
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Ready for synthesis</span>
                  </div>
                  <h1 className="text-base font-medium text-[#F3F4F6]">
                    Describe your data query or pattern on the left
                  </h1>
                  <p className="text-sm text-[#8B949E] leading-relaxed max-w-xl">
                    Enter natural language in English or Hindi, attach optional table DDL or log lines, and generate dialect-accurate output with token-level documentation.
                  </p>
                </div>

                <div className="border-t border-[#22262C] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-medium text-[#F3F4F6]">Output Pipeline</div>
                    <ul className="space-y-1 text-[#8B949E] font-mono">
                      <li className="flex items-center gap-1.5">
                        <ChevronRight className="w-3 h-3 text-[#8B949E]" />
                        <span>Formatted {activeDialect} code</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <ChevronRight className="w-3 h-3 text-[#8B949E]" />
                        <span>Clause &amp; token breakdown</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <ChevronRight className="w-3 h-3 text-[#8B949E]" />
                        <span>
                          {mode === "regex"
                            ? "Real-time JS RegExp sandbox"
                            : "Indexing & edge-case caveats"}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-medium text-[#F3F4F6]">Keyboard Shortcuts</div>
                    <div className="space-y-1.5 text-[#8B949E]">
                      <div className="flex items-center justify-between gap-2">
                        <span>Generate query</span>
                        <kbd className="px-1.5 py-0.5 bg-[#0B0C0E] border border-[#22262C] rounded font-mono text-[11px] text-[#F3F4F6]">
                          ⌘ + Enter
                        </kbd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Close history drawer</span>
                        <kbd className="px-1.5 py-0.5 bg-[#0B0C0E] border border-[#22262C] rounded font-mono text-[11px] text-[#F3F4F6]">
                          Esc
                        </kbd>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!loading && !output && mode === "regex" && (
              <div className="space-y-3">
                <div className="border border-[#22262C] bg-[#121417] rounded-md p-3.5 space-y-2">
                  <label
                    htmlFor="manual-regex-pattern"
                    className="block text-xs font-medium text-[#8B949E]"
                  >
                    Manual Pattern (Test locally anytime)
                  </label>
                  <input
                    id="manual-regex-pattern"
                    type="text"
                    value={manualPattern}
                    onChange={(e) => setManualPattern(e.target.value)}
                    spellCheck={false}
                    placeholder="Type a regex pattern (e.g. \\b\\d{4}-\\d{2}-\\d{2}\\b)..."
                    className="w-full px-3 py-2 bg-[#0B0C0E] border border-[#22262C] focus:border-[#3B82F6] focus:outline-none rounded font-mono text-[13px] text-[#F3F4F6] placeholder:text-[#8B949E]/60"
                  />
                </div>
                <RegexSandbox
                  pattern={manualPattern}
                  engine={regexEngine}
                  testString={testString}
                  onTestStringChange={setTestString}
                  flags={regexFlags}
                  onFlagsChange={setRegexFlags}
                />
              </div>
            )}

            {output && (
              <div className={`space-y-5 ${loading ? "opacity-60 transition-opacity" : ""}`}>
                {/* Concise 1-sentence technical summary */}
                <p className="text-sm text-[#F3F4F6] leading-relaxed">
                  {output.summary}
                </p>

                {/* Code Output Container */}
                <CodeOutputBlock
                  code={output.query}
                  mode={displayedMode}
                  dialect={displayedDialect}
                />

                {/* Live Regex Sandbox (Visible only in Regex mode) */}
                {mode === "regex" && displayedMode === "regex" && (
                  <RegexSandbox
                    pattern={output.query}
                    engine={displayedDialect as RegexEngine}
                    testString={testString}
                    onTestStringChange={setTestString}
                    flags={regexFlags}
                    onFlagsChange={setRegexFlags}
                  />
                )}

                {/* Clause-by-Clause Breakdown Table */}
                {output.breakdown.length > 0 && (
                  <section className="border border-[#22262C] bg-[#121417] rounded-md overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-[#22262C] flex items-center justify-between">
                      <h2 className="text-xs font-medium text-[#F3F4F6]">
                        {displayedMode === "sql"
                          ? "Clause-by-Clause Breakdown"
                          : "Token Breakdown"}
                      </h2>
                      <span className="text-xs font-mono text-[#8B949E] tabular-nums">
                        {output.breakdown.length}{" "}
                        {output.breakdown.length === 1 ? "item" : "items"}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <tbody className="divide-y divide-[#22262C]">
                          {output.breakdown.map((row, idx) => (
                            <tr key={idx} className="align-top">
                              <td className="px-3.5 py-2.5 font-mono text-xs text-[#93C5FD] whitespace-pre-wrap break-words w-[36%] min-w-[140px] border-r border-[#22262C]/70">
                                {row.token}
                              </td>
                              <td className="px-3.5 py-2.5 text-xs text-[#F3F4F6]/90 leading-relaxed">
                                {row.detail}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* Performance / Edge-Case Caveats Callout */}
                {output.caveats && (
                  <section className="border border-[#22262C] bg-[#121417] rounded-md p-3.5 space-y-1">
                    <h2 className="text-xs font-medium text-[#F3F4F6]">
                      Performance &amp; Edge-Case Notes
                    </h2>
                    <p className="text-xs text-[#8B949E] leading-relaxed">
                      {output.caveats}
                    </p>
                  </section>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      <HistoryDrawer
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onSelect={handleSelectHistory}
        onDelete={handleDeleteHistory}
        onClearAll={handleClearHistory}
      />
    </div>
  );
}
