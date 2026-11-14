"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

const PRESETS = [
  { days: 7, label: "7 days" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "30 days" },
  { days: 90, label: "Quarter" },
];

/**
 * Presets only — the dashboard is a glance screen, the analytics page owns the
 * free-form range. The period lives in the URL (`?days=`), so a picked window is
 * shareable and survives refresh; the server caches each window under the same
 * `dashboard` tag, and every bundle write still expires it.
 */
export function DashboardPeriodPicker({ days }: { days: number }) {
  const router = useRouter();

  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Dashboard period">
      {PRESETS.map((preset) => {
        const selected = days === preset.days;
        return (
          <button
            key={preset.days}
            type="button"
            aria-pressed={selected}
            onClick={() => router.replace(preset.days === 30 ? "/" : `/?days=${preset.days}`, { scroll: false })}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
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
  );
}