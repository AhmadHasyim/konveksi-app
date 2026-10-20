"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends Omit<React.ComponentProps<"select">, "children"> {
  options: SelectOption[];
  placeholder?: string;
}

/**
 * Select searchable (gaya Select2): trigger + dropdown dengan kolom cari.
 * API tetap sama dengan <select> (value/onChange/options/placeholder) agar
 * seluruh pemakaian lama tidak perlu diubah.
 */
export function Select({
  className,
  options,
  placeholder,
  value,
  onChange,
  disabled,
  id,
  title,
  "aria-label": ariaLabel,
}: SelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const [pos, setPos] = React.useState<{ top: number; left: number; width: number; up: boolean } | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = React.useId();

  const selected = String(value ?? "");
  const allOptions = React.useMemo(
    () => (placeholder ? [{ value: "", label: placeholder }, ...options] : options),
    [options, placeholder],
  );
  const selectedLabel = allOptions.find((o) => o.value === selected)?.label;
  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return allOptions;
    return allOptions.filter(
      (o) => o.label.toLowerCase().includes(needle) || o.value.toLowerCase().includes(needle),
    );
  }, [allOptions, query]);

  const updatePos = React.useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 16);
    const left = Math.min(Math.max(rect.left, 8), window.innerWidth - width - 8);
    const panelHeight = 300;
    const spaceBelow = window.innerHeight - rect.bottom;
    const up = spaceBelow < panelHeight && rect.top > spaceBelow;
    setPos({ top: up ? rect.top - 6 : rect.bottom + 6, left, width, up });
  }, []);

  React.useEffect(() => {
    if (!open) return;
    updatePos();
    const onViewport = () => updatePos();
    window.addEventListener("resize", onViewport);
    window.addEventListener("scroll", onViewport, true);
    return () => {
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("scroll", onViewport, true);
    };
  }, [open, updatePos]);

  React.useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  function openDropdown() {
    updatePos();
    setQuery("");
    setActive(0);
    setOpen(true);
  }

  function commit(next: string) {
    onChange?.({ target: { value: next } } as unknown as React.ChangeEvent<HTMLSelectElement>);
    setOpen(false);
    setQuery("");
  }

  function onTriggerKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
      e.preventDefault();
      openDropdown();
    }
  }

  function onSearchKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length) setActive((a) => Math.min(a + 1, filtered.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length) setActive((a) => Math.max(a - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const option = filtered[active];
      if (option) commit(option.value);
    }
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <button
        type="button"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openDropdown())}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-card px-3 text-left text-sm text-slate-900 outline-none transition-colors hover:border-slate-300 focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60",
          className,
        )}
      >
        <span className={cn("truncate", !selectedLabel && "text-slate-400")}>
          {selectedLabel ?? placeholder ?? "—"}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} />
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={panelRef}
              id={listboxId}
              role="listbox"
              style={{
                position: "fixed",
                top: pos.top,
                left: pos.left,
                width: pos.width,
                zIndex: 80,
                transform: pos.up ? "translateY(-100%)" : undefined,
              }}
              className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 px-3">
                <Search className="size-3.5 shrink-0 text-slate-400" aria-hidden />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onSearchKeyDown}
                  placeholder="Cari…"
                  aria-label="Cari opsi"
                  className="h-9 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
              <ul className="max-h-60 overflow-y-auto p-1">
                {filtered.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-slate-400">Tidak ada hasil</li>
                ) : (
                  filtered.map((o, i) => {
                    const isSelected = o.value === selected;
                    return (
                      <li key={`${o.value}-${i}`}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setActive(i)}
                          onClick={() => commit(o.value)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                            i === active ? "bg-teal-50 text-teal-800" : "text-slate-700 hover:bg-slate-50",
                            isSelected && "font-medium",
                          )}
                        >
                          <span className="truncate">{o.label}</span>
                          {isSelected ? <Check className="size-3.5 shrink-0 text-teal-600" /> : null}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
