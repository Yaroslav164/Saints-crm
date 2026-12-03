"use client";

import { ChevronDownIcon, SearchIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUS_META, STATUS_ORDER } from "@/lib/status";
import { cn } from "@/lib/utils";
import { withParams, type QueryState } from "@/hooks/useBundles";
import type { BundleFacets } from "@/types";

const ALL = "all";

function readForm(data: FormData): QueryState {
  const patch: QueryState = {};
  for (const key of ["search", "roiMin", "roiMax", "dateFrom", "dateTo"]) {
    patch[key] = String(data.get(key) ?? "").trim();
  }
  return patch;
}

const ARCHIVE_OPTIONS = [
  { id: ALL, label: "Active + archived" },
  { id: "false", label: "Active only" },
  { id: "true", label: "Archived only" },
];

/**
 * Filter bar. Selects and status chips commit immediately; the free-text fields
 * commit on submit (Enter or Search) so a query is not fired per keystroke.
 * `formKey` remounts the form on reset, which is how the uncontrolled inputs are
 * cleared without mirroring them into state.
 */
export function BundleFilters({
  state,
  facets,
  formKey,
  onChange,
  onReset,
}: {
  state: QueryState;
  facets: BundleFacets;
  formKey: number;
  onChange: (next: QueryState) => void;
  onReset: () => void;
}) {
  const activeStatuses = state.status?.split(",").map((status) => status.trim()) ?? [];
  const statuses = STATUS_ORDER.filter((status) => activeStatuses.includes(status));
  const apply = (patch: QueryState) => onChange(withParams(state, patch));
  const mine = ["true", "1", "on"].includes(state.mine);
  const archived = state.archived
    ? String(["true", "1", "on"].includes(state.archived))
    : ALL;

  const toggleStatus = (value: (typeof STATUS_ORDER)[number]) => {
    const next = statuses.includes(value) ? statuses.filter((item) => item !== value) : [...statuses, value];
    apply({ status: next.join(",") });
  };

  const setSingle = (key: string, value: string) =>
    apply({ [key]: value === ALL ? "" : value });

  const advanced = [
    { key: "offerId", label: "Offer", value: facets.offers.find((item) => item.id === state.offerId)?.label },
    { key: "userId", label: "Buyer", value: facets.buyers.find((item) => item.id === state.userId)?.label },
    { key: "geoId", label: "GEO", value: facets.geos.find((item) => item.id === state.geoId)?.label },
    { key: "tagId", label: "Tag", value: facets.tags.find((item) => item.id === state.tagId)?.label },
    { key: "archived", label: "State", value: ARCHIVE_OPTIONS.find((item) => item.id === archived)?.label },
    { key: "roiMin", label: "Min ROI", value: `${state.roiMin}%` },
    { key: "roiMax", label: "Max ROI", value: `${state.roiMax}%` },
    { key: "dateFrom", label: "Created from (UTC)" },
    { key: "dateTo", label: "Created to (UTC)" },
    { key: "mine", label: "My bundles" },
  ].filter(({ key }) => key === "mine" ? mine : state[key]);
  const hasFilters = Boolean(state.search || statuses.length || advanced.length);

  return (
    <form
      key={formKey}
      className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4"
      onSubmit={(event) => {
        event.preventDefault();
        apply(readForm(new FormData(event.currentTarget)));
      }}
    >
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            key={state.search ?? ""}
            id="bundle-search"
            name="search"
            defaultValue={state.search ?? ""}
            placeholder="Search by name"
            className="h-9 pl-8"
            aria-label="Search bundles by name"
            // "/" from the page shortcut lands here; the hint only claims the key while it
            // is actually reachable, so the placeholder and the tooltip are the same promise.
            title="Search by name — press / to focus"
          />
        </div>
        <Button type="submit" size="lg" variant="outline">
          Search
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
        {STATUS_ORDER.map((value) => {
          const selected = statuses.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleStatus(value)}
              className={cn(
                "min-h-8 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                selected
                  ? STATUS_META[value].badgeClass
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {STATUS_META[value].emoji} {STATUS_META[value].label}
            </button>
          );
        })}
      </div>

      <details className="group border-t border-border pt-2">
        <summary className="flex min-h-9 w-fit cursor-pointer list-none items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <SlidersHorizontalIcon className="size-4" aria-hidden />
          More filters{advanced.length > 0 ? ` (${advanced.length})` : ""}
          <ChevronDownIcon className="size-4 text-muted-foreground group-open:rotate-180" aria-hidden />
        </summary>
        <fieldset className="grid min-w-0 grid-cols-2 items-end gap-3 pt-2 sm:grid-cols-3 lg:grid-cols-4">
          <legend className="sr-only">Additional bundle filters</legend>
          <FilterSelect
            id="offerId"
            label="Offer"
            value={state.offerId ?? ALL}
            options={[{ id: ALL, label: "All offers" }, ...facets.offers]}
            onChange={(value) => setSingle("offerId", value)}
          />
          <FilterSelect
            id="userId"
            label="Buyer"
            value={mine ? "mine" : state.userId ?? ALL}
            options={[{ id: ALL, label: "All buyers" }, { id: "mine", label: "My bundles" }, ...facets.buyers]}
            onChange={(value) => apply({ mine: value === "mine" ? "1" : "", userId: value === "mine" || value === ALL ? "" : value })}
          />
          <FilterSelect
            id="geoId"
            label="GEO"
            value={state.geoId ?? ALL}
            options={[{ id: ALL, label: "All GEOs" }, ...facets.geos]}
            onChange={(value) => setSingle("geoId", value)}
          />
          <FilterSelect
            id="tagId"
            label="Tag"
            value={state.tagId ?? ALL}
            options={[{ id: ALL, label: "All tags" }, ...facets.tags]}
            onChange={(value) => setSingle("tagId", value)}
          />
          <FilterSelect
            id="archived"
            label="State"
            value={archived}
            options={ARCHIVE_OPTIONS}
            onChange={(value) => setSingle("archived", value)}
          />

          <Field id="roiMin" label="ROI min %">
            <Input key={state.roiMin ?? ""} id="roiMin" name="roiMin" type="number" step="any" defaultValue={state.roiMin ?? ""} className="h-9" />
          </Field>
          <Field id="roiMax" label="ROI max %">
            <Input key={state.roiMax ?? ""} id="roiMax" name="roiMax" type="number" step="any" defaultValue={state.roiMax ?? ""} className="h-9" />
          </Field>

          <Field id="dateFrom" label="Created from (UTC)">
            <Input key={state.dateFrom ?? ""} id="dateFrom" name="dateFrom" type="date" defaultValue={state.dateFrom ?? ""} className="h-9" />
          </Field>
          <Field id="dateTo" label="Created to (UTC)">
            <Input key={state.dateTo ?? ""} id="dateTo" name="dateTo" type="date" defaultValue={state.dateTo ?? ""} className="h-9" />
          </Field>
          <div className="col-span-full">
            <Button type="submit" variant="outline">Apply filters</Button>
          </div>
        </fieldset>
      </details>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Applied filters">
          {state.search && <FilterChip label={`Search: ${state.search}`} onRemove={() => apply({ search: "" })} />}
          {statuses.map((status) => (
            <FilterChip key={status} label={STATUS_META[status].label} onRemove={() => toggleStatus(status)} />
          ))}
          {advanced.map(({ key, label, value }) => (
            <FilterChip
              key={key}
              label={key === "mine" ? label : `${label}: ${value ?? state[key]}`}
              onRemove={() => apply({ [key]: "" })}
            />
          ))}
          <Button type="button" size="sm" variant="ghost" onClick={onReset}>Clear filters</Button>
        </div>
      )}
    </form>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full bg-muted px-2.5 text-xs hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      onClick={onRemove}
      aria-label={`Remove filter: ${label}`}
    >
      <span className="truncate">{label}</span>
      <XIcon className="size-3.5 shrink-0" aria-hidden />
    </button>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Field id={id} label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full data-[size=default]:h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
