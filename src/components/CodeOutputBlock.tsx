import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { Dialect, Mode } from "../types";
import {
  TOKEN_COLOR_CLASS,
  tokenizeRegexLine,
  tokenizeSqlLine,
} from "../utils/syntaxHighlight";

interface CodeOutputBlockProps {
  code: string;
  mode: Mode;
  dialect: Dialect;
}

export function CodeOutputBlock({ code, mode, dialect }: CodeOutputBlockProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [code]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = code;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const lines = code.split("\n");

  return (
    <div className="border border-[#22262C] bg-[#0D0F12] rounded-md overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#22262C] bg-[#121417]">
        <div className="flex items-center gap-2 text-xs font-mono text-[#8B949E]">
          <span>{mode === "sql" ? "SQL" : "Regex"}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#F3F4F6]">{dialect}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {lines.length} {lines.length === 1 ? "line" : "lines"}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-[#F3F4F6] bg-[#181B20] hover:bg-[#22262C] border border-[#22262C] rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] whitespace-nowrap shrink-0 cursor-pointer"
          aria-label={copied ? "Copied to clipboard" : "Copy output"}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#8FB996]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#8B949E]" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div className="overflow-x-auto py-3">
        <table className="w-full border-collapse font-mono text-[13px] leading-[1.6]">
          <tbody>
            {lines.map((line, idx) => {
              const tokens =
                mode === "sql" ? tokenizeSqlLine(line) : tokenizeRegexLine(line);
              return (
                <tr key={idx} className="hover:bg-[#121417]/60">
                  <td
                    className="select-none text-right pr-4 pl-3.5 text-[#6E7681] tabular-nums align-top w-10 text-xs leading-[1.73]"
                    aria-hidden="true"
                  >
                    {idx + 1}
                  </td>
                  <td className="pr-4 whitespace-pre text-[#E5E7EB]">
                    {tokens.length === 0 ? (
                      "\u00A0"
                    ) : (
                      tokens.map((tok, tIdx) => (
                        <span key={tIdx} className={TOKEN_COLOR_CLASS[tok.kind]}>
                          {tok.text}
                        </span>
                      ))
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
