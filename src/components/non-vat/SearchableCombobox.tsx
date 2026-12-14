"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  searchText: string;
}

interface SearchableComboboxProps {
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  required?: boolean;
  inputClassName?: string;
}

export function SearchableCombobox({
  options,
  value,
  onChange,
  placeholder = "พิมพ์เพื่อค้นหา...",
  emptyText = "ไม่พบข้อมูลที่ตรงกัน",
  required = false,
  inputClassName = "w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white",
}: SearchableComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options.slice(0, 60);
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    return options
      .filter((opt) => {
        const hay = opt.searchText.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 60);
  }, [options, query]);

  const displayValue = open ? query : selectedOption?.label ?? "";

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search
          size={14}
          className="absolute left-2.5 text-slate-400 pointer-events-none"
        />
        <input
          type="text"
          value={displayValue}
          required={required && !value}
          placeholder={selectedOption ? selectedOption.label : placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            } else if (e.key === "Enter" && open && filtered.length > 0) {
              e.preventDefault();
              onChange(filtered[0].value);
              setOpen(false);
              setQuery("");
            }
          }}
          className={`${inputClassName} pl-8 pr-12`}
        />
        <div className="absolute right-2 flex items-center gap-1">
          {(value || query) && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="ล้างค่าที่เลือก"
              onClick={() => {
                onChange("");
                setQuery("");
                setOpen(true);
              }}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
          <ChevronDown
            size={14}
            className="text-slate-400 pointer-events-none"
          />
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400">{emptyText}</div>
          ) : (
            filtered.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(opt.value);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs hover:bg-cyan-50 cursor-pointer flex flex-col ${
                    active ? "bg-cyan-50 text-cyan-800 font-semibold" : "text-slate-700"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="text-[11px] text-slate-400 truncate">{opt.sublabel}</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
