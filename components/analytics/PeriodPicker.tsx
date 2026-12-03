"use client";

import { useState } from "react";
import { CalendarDaysIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { WindowState } from "@/hooks/useAnalytics";

const PRESETS = [
  { days: "7", label: "7 days" },
  { days: "14", label: "14 days" },
  { days: "30", label: "30 days" },
  { days: "90", label: "90 days" },
];

/**
 * Period control. Presets and an explicit range write into the same URL state, and the
 * free-text dates commit on submit rather than per keystroke — the pattern the bundle
 * filter bar already uses, so an incomplete date never fires a query.
 */
export function PeriodPicker({
  state,
  defaultDays,
  onChange,
}: {
  state: WindowState;
  defaultDays: string;
  onChange: (next: WindowState) => void;
}) {
  const custom = Boolean(state.from || state.to);
  const days = state.days ?? defaultDays;
  const [resetKey, setResetKey] = useState(0);
  const [rangeError, setRangeError] = useState("");

  const pickPreset = (value: string) => {
    setResetKey((current) => current + 1);
    setRangeError("");
    onChange({ ...state, days: value, from: "", to: "" });
  };

  const applyRange = (data: FormData) => {
    const from = String(data.get("from") ?? "").trim();
    const to = String(data.get("to") ?? "").trim();
    if (from && to && from > to) {
      setRangeError("The end date must be on or after the start date.");
      return;
    }
    setRangeError("");
    onChange({ ...state, from, to });
  };

  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Period">
        {PRESETS.map((preset) => {
          const selected = !custom && days === preset.days;
          return (
            <button
              key={preset.days}
              type="button"
              aria-pressed={selected}
              onClick={() => pickPreset(preset.days)}
              className={cn(
                "min-h-9 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <form
        key={`${resetKey}:${state.from ?? ""}:${state.to ?? ""}`}
        className="flex min-w-0 flex-wrap items-end gap-2"
        onChange={() => { if (rangeError) setRangeError(""); }}
        onSubmit={(event) => {
          event.preventDefault();
          applyRange(new FormData(event.currentTarget));
        }}
      >
        <RangeField name="from" label="From" value={state.from ?? ""} error={Boolean(rangeError)} />
        <RangeField name="to" label="To" value={state.to ?? ""} error={Boolean(rangeError)} />
        <Button type="submit" size="lg" variant="outline">
          <CalendarDaysIcon />
          Apply
        </Button>
        {rangeError && <p id="analytics-range-error" role="alert" className="w-full text-xs text-destructive">{rangeError}</p>}
      </form>

      {custom && (
        <Button type="button" size="lg" variant="ghost" onClick={() => pickPreset(days)}>
          <RotateCcwIcon />
          Back to preset
        </Button>
      )}
    </div>
  );
}

function RangeField({ name, label, value, error }: { name: "from" | "to"; label: string; value: string; error: boolean }) {
  const id = `analytics-${name}`;
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        name={name}
        type="date"
        defaultValue={value}
        aria-invalid={error || undefined}
        aria-describedby={error ? "analytics-range-error" : undefined}
        className="h-9 w-36 max-w-full"
      />
    </div>
  );
}
