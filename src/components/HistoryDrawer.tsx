import { useEffect } from "react";
import { Trash2, X } from "lucide-react";
import type { HistoryEntry } from "../types";

interface HistoryDrawerProps {
  open: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onSelect: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function HistoryDrawer({
  open,
  entries,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Synthesis history"
    >
      <div
        className="fixed inset-0 bg-black/60 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-md h-full bg-[#121417] border-l border-[#22262C] flex flex-col">
        <div className="h-12 px-4 border-b border-[#22262C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium text-[#F3F4F6]">History</h2>
            <span className="text-xs font-mono text-[#8B949E] tabular-nums">
              · {entries.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-2 py-1 text-xs text-[#8B949E] hover:text-[#F3F4F6] rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="p-1.5 text-[#8B949E] hover:text-[#F3F4F6] rounded hover:bg-[#1B1F24] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#22262C]">
          {entries.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#F3F4F6] mb-1">No history yet</p>
              <p className="text-xs text-[#8B949E] leading-relaxed">
                Generated SQL queries and regular expressions are saved locally in your browser.
              </p>
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="group p-4 hover:bg-[#171A1E] transition-colors duration-150"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-[#8B949E]">
                    <span className="text-[#F3F4F6] font-medium">
                      {entry.mode === "sql" ? "SQL" : "Regex"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.dialect}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTimestamp(entry.timestamp)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(entry.id);
                    }}
                    aria-label="Delete history item"
                    className="p-1 text-[#8B949E] opacity-60 group-hover:opacity-100 hover:text-[#F3F4F6] rounded transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelect(entry)}
                  className="w-full text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6] rounded cursor-pointer"
                >
                  <p className="text-xs text-[#F3F4F6] line-clamp-2 leading-relaxed mb-2">
                    {entry.intent}
                  </p>
                  <pre className="px-2.5 py-2 bg-[#0D0F12] border border-[#22262C] rounded font-mono text-[11px] text-[#8B949E] overflow-hidden text-ellipsis whitespace-nowrap">
                    {entry.output.query.split("\n")[0]}
                  </pre>
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
