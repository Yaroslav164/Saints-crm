"use client";

import { useState, type FormEvent } from "react";
import { useWatch, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { STATUS_META, STATUS_ORDER } from "@/lib/status";
import { cn, formatCurrency, formatNumber, formatPercent, roundTo } from "@/lib/utils";
import { RequestError } from "@/lib/api-client";
import { bundleMetricChange } from "@/lib/bundle-metrics";
import { bundleSchema, type BundleForm as BundleValues } from "@/lib/validations";
import type { BundleDetail, BundleFacets, BundleListItem } from "@/types";
import type { BundleStatus } from "@/lib/generated/prisma/enums";

/**
 * Form value shape. Money and counters stay strings here because that is what a
 * number input holds; `bundleSchema` coerces them on submit, so the UI never has
 * to fight `NaN` while a field is half-typed.
 */
type BundleFormValues = {
  name: string;
  offerId: string;
  angle: string;
  creative: string;
  geoIds: string[];
  userId: string;
  status: BundleStatus;
  budgetPlanned: string;
  budgetSpent: string;
  revenue: string;
  clicks: string;
  conversions: string;
  metricDate?: string;
  notes: string;
  tagIds: string[];
};

const EMPTY: BundleFormValues = {
  name: "",
  offerId: "",
  angle: "",
  creative: "",
  geoIds: [],
  userId: "",
  status: "IDEA",
  budgetPlanned: "0",
  budgetSpent: "0",
  revenue: "0",
  clicks: "0",
  conversions: "0",
  metricDate: undefined,
  notes: "",
  tagIds: [],
};

function toValues(bundle: BundleListItem): BundleFormValues {
  return {
    name: bundle.name,
    offerId: bundle.offer.id,
    angle: bundle.angle,
    creative: bundle.creative ?? "",
    geoIds: bundle.geos.map((geo) => geo.id),
    userId: bundle.buyer.id,
    status: bundle.status,
    budgetPlanned: String(bundle.budgetPlanned),
    budgetSpent: String(bundle.budgetSpent),
    revenue: String(bundle.revenue),
    clicks: String(bundle.clicks),
    conversions: String(bundle.conversions),
    notes: bundle.notes ?? "",
    tagIds: bundle.tags.map((tag) => tag.id),
  };
}

const num = (value: string) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function BundleForm({
  facets,
  isAdmin,
  bundle,
  daily,
  pending,
  onSubmit,
  onCancel,
}: {
  facets: BundleFacets;
  isAdmin: boolean;
  bundle?: BundleListItem | null;
  daily?: BundleDetail["daily"];
  pending: boolean;
  onSubmit: (values: BundleValues, totalsOnly: boolean) => Promise<void>;
  onCancel: () => void;
}) {
  const [totalsOnly, setTotalsOnly] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BundleFormValues, unknown, BundleValues>({
    // The schema coerces strings to numbers and carries defaults, so its input
    // type is wider than the form's; the resolver is where the two meet.
    resolver: zodResolver(bundleSchema) as unknown as Resolver<BundleFormValues, unknown, BundleValues>,
    defaultValues: bundle ? toValues(bundle) : { ...EMPTY, userId: facets.buyers[0]?.id ?? "" },
  });

  // useWatch rather than watch(): the React Compiler rule flags watch() because
  // its result cannot be memoized safely, and these values feed renders below.
  const values = useWatch({ control }) as BundleFormValues;
  const totals = {
    budgetSpent: num(values.budgetSpent),
    revenue: num(values.revenue),
    clicks: num(values.clicks),
    conversions: num(values.conversions),
  };
  const change = bundleMetricChange(totals, bundle ?? { budgetSpent: 0, revenue: 0, clicks: 0, conversions: 0 });
  const canAdjustTotals = Boolean(bundle && change && Object.values(change).some((value) => value < 0));
  const skipDate = canAdjustTotals && totalsOnly;
  const date = daily?.find((day) => day.day === values.metricDate);
  const submitting = pending || isSubmitting;

  const derived = {
    cr: roundTo(totals.clicks ? (totals.conversions / totals.clicks) * 100 : 0, 2),
    roi: roundTo(totals.budgetSpent ? ((totals.revenue - totals.budgetSpent) / totals.budgetSpent) * 100 : 0, 2),
    roas: roundTo(totals.budgetSpent ? totals.revenue / totals.budgetSpent : 0, 2),
    profit: roundTo(totals.revenue - totals.budgetSpent),
  };

  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    void handleSubmit(async (submitted) => {
      if (change && !skipDate && !submitted.metricDate) {
        setError("metricDate", { message: "Choose the date to record these metrics" }, { shouldFocus: true });
        return;
      }
      try {
        await onSubmit(submitted, skipDate);
      } catch (error) {
        const fields = error instanceof RequestError ? error.fields : undefined;
        let firstField: HTMLElement | null = null;
        const otherMessages: string[] = [];

        for (const [name, message] of Object.entries(fields ?? {})) {
          const field = name.split(".")[0] as keyof BundleFormValues;
          const input = form.querySelector<HTMLElement>(`#${CSS.escape(field)}`);
          if (Object.hasOwn(EMPTY, field) && input) {
            setError(field, { type: "server", message });
            firstField ??= input;
          } else {
            otherMessages.push(message);
          }
        }

        const message = otherMessages.join(" ") || (firstField
          ? "Review the highlighted fields."
          : error instanceof Error ? error.message : "Could not save this bundle.");
        setError("root.server", { type: "server", message });
        requestAnimationFrame(() => (firstField ?? form.querySelector<HTMLElement>("#bundle-form-error"))?.focus());
      }
    })(event);
  };

  return (
    <form onSubmit={submitForm} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Bundle name" error={errors.name?.message} className="sm:col-span-2">
          <Input id="name" placeholder="Dating US - Smartlink - Video v2" {...fieldFeedback("name", errors.name?.message)} {...register("name")} />
        </Field>

        <Field id="offerId" label="Offer" error={errors.offerId?.message}>
          <Select value={values.offerId} onValueChange={(value) => setValue("offerId", value, { shouldValidate: true })}>
            <SelectTrigger id="offerId" className="w-full" {...fieldFeedback("offerId", errors.offerId?.message)}>
              <SelectValue placeholder="Pick an offer" />
            </SelectTrigger>
            <SelectContent>
              {facets.offers.map((offer) => (
                <SelectItem key={offer.id} value={offer.id}>
                  {offer.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field id="status" label="Status" error={errors.status?.message}>
          <Select value={values.status} onValueChange={(value) => setValue("status", value as BundleStatus, { shouldValidate: true })}>
            <SelectTrigger id="status" className="w-full" {...fieldFeedback("status", errors.status?.message)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_ORDER.map((status) => (
                <SelectItem key={status} value={status}>
                  {STATUS_META[status].emoji} {STATUS_META[status].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field id="angle" label="Angle / approach" error={errors.angle?.message} className="sm:col-span-2">
          <Textarea id="angle" rows={2} placeholder="What the creative sells and how" {...fieldFeedback("angle", errors.angle?.message)} {...register("angle")} />
        </Field>

        <Field id="creative" label="Creative (URL)" error={errors.creative?.message} hint="Link to the drive folder or landing" className="sm:col-span-2">
          <Input id="creative" inputMode="url" placeholder="https://drive.google.com/..." {...fieldFeedback("creative", errors.creative?.message, true)} {...register("creative")} />
        </Field>

        <MultiSelect
          id="geoIds"
          label="GEO"
          options={facets.geos}
          value={values.geoIds}
          onChange={(next) => setValue("geoIds", next, { shouldValidate: true })}
          error={errors.geoIds?.message}
        />

        <MultiSelect
          id="tagIds"
          label="Tags"
          options={facets.tags}
          value={values.tagIds}
          onChange={(next) => setValue("tagIds", next, { shouldValidate: true })}
          error={errors.tagIds?.message}
        />

        {isAdmin && (
          <Field id="userId" label="Buyer" error={errors.userId?.message} hint="Only an admin can reassign">
            <Select value={values.userId} onValueChange={(value) => setValue("userId", value, { shouldValidate: true })}>
              <SelectTrigger id="userId" className="w-full" {...fieldFeedback("userId", errors.userId?.message, true)}>
                <SelectValue placeholder="Assign a buyer" />
              </SelectTrigger>
              <SelectContent>
                {facets.buyers.map((buyer) => (
                  <SelectItem key={buyer.id} value={buyer.id}>
                    {buyer.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        <fieldset className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:col-span-2">
          <legend className="mb-2 text-sm font-medium">Lifetime totals</legend>
          <Field id="budgetPlanned" label="Planned budget, $" error={errors.budgetPlanned?.message}>
            <Input id="budgetPlanned" type="number" min="0" step="0.01" {...fieldFeedback("budgetPlanned", errors.budgetPlanned?.message)} {...register("budgetPlanned")} />
          </Field>
          <Field id="budgetSpent" label="Spent, $" error={errors.budgetSpent?.message}>
            <Input id="budgetSpent" type="number" min="0" step="0.01" {...fieldFeedback("budgetSpent", errors.budgetSpent?.message)} {...register("budgetSpent")} />
          </Field>
          <Field id="revenue" label="Revenue, $" error={errors.revenue?.message}>
            <Input id="revenue" type="number" min="0" step="0.01" {...fieldFeedback("revenue", errors.revenue?.message)} {...register("revenue")} />
          </Field>
          <Field id="clicks" label="Clicks" error={errors.clicks?.message}>
            <Input id="clicks" type="number" min="0" step="1" {...fieldFeedback("clicks", errors.clicks?.message)} {...register("clicks")} />
          </Field>
          <Field id="conversions" label="Conversions" error={errors.conversions?.message}>
            <Input id="conversions" type="number" min="0" step="1" {...fieldFeedback("conversions", errors.conversions?.message)} {...register("conversions")} />
          </Field>
        </fieldset>

        {change && (
          <div className="space-y-3 rounded-lg border border-border p-3 sm:col-span-2">
            {!skipDate && (
              <>
                <Field
                  id="metricDate"
                  label="Metric date (UTC)"
                  error={errors.metricDate?.message}
                  hint={bundle
                    ? "Analytics applies the change in lifetime totals to this date."
                    : "Analytics records the initial totals on this date."}
                >
                  <Input
                    id="metricDate"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    aria-required="true"
                    className="w-40 max-w-full"
                    {...fieldFeedback("metricDate", errors.metricDate?.message, true)}
                    {...register("metricDate", { setValueAs: (value) => value || undefined })}
                  />
                </Field>
                <MetricPreview change={change} date={date} />
              </>
            )}
            {canAdjustTotals && (
              <div className="flex items-start gap-2">
                <Checkbox
                  id="totals-only"
                  checked={skipDate}
                  onCheckedChange={(checked) => {
                    setTotalsOnly(checked === true);
                    if (checked === true) setValue("metricDate", undefined, { shouldValidate: true });
                  }}
                  aria-describedby="totals-only-description"
                  className="mt-0.5"
                />
                <div className="space-y-1">
                  <Label htmlFor="totals-only">Correct lifetime totals only</Label>
                  <p id="totals-only-description" className="text-xs text-muted-foreground">
                    Use for corrections to totals without a daily record. Daily reports keep their current values.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs text-muted-foreground">Calculated from the numbers above</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "CR", value: `${derived.cr.toFixed(2)}%` },
              { label: "ROI", value: formatPercent(derived.roi), tone: derived.roi },
              { label: "ROAS", value: derived.roas.toFixed(2) },
              { label: "Profit", value: formatCurrency(derived.profit), tone: derived.profit },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-muted/60 px-3 py-2">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p
                  className={cn(
                    "text-sm font-medium tabular-nums",
                    item.tone === undefined ? undefined : item.tone > 0 ? "text-success" : item.tone < 0 ? "text-destructive" : undefined,
                  )}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <Field id="notes" label="Notes" error={errors.notes?.message} className="sm:col-span-2">
          <Textarea id="notes" rows={3} placeholder="Findings, decisions, next steps" {...fieldFeedback("notes", errors.notes?.message)} {...register("notes")} />
        </Field>
      </div>

      {errors.root?.server?.message && (
        <p id="bundle-form-error" role="alert" tabIndex={-1} className="text-sm text-destructive">
          {errors.root.server.message}
        </p>
      )}
      <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-popover py-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : bundle ? "Save changes" : "Create bundle"}
        </Button>
      </div>
    </form>
  );
}

function MetricPreview({
  change,
  date,
}: {
  change: NonNullable<ReturnType<typeof bundleMetricChange>>;
  date: BundleDetail["daily"][number] | undefined;
}) {
  const rows = [
    { label: "Spent", delta: change.spent, format: formatCurrency, current: date?.spent },
    { label: "Revenue", delta: change.revenue, format: formatCurrency, current: date?.revenue },
    { label: "Clicks", delta: change.clicks, format: formatNumber },
    { label: "Conversions", delta: change.conversions, format: formatNumber },
  ];

  return (
    <table className="w-full text-xs tabular-nums">
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 text-left font-normal">Metric</th>
          <th scope="col" className="py-1 text-right font-normal">Daily change</th>
          {date && <th scope="col" className="py-1 text-right font-normal">Projected day total</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-border border-t border-border">
        {rows.map(({ label, delta, format, current }) => (
          <tr key={label}>
            <th scope="row" className="py-1.5 text-left font-normal">{label}</th>
            <td className="py-1.5 text-right font-medium">{delta > 0 ? "+" : ""}{format(delta)}</td>
            {date && <td className="py-1.5 text-right">{current === undefined ? "—" : format(current + delta)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function fieldFeedback(id: string, error?: string, hasHint = false) {
  return {
    "aria-invalid": Boolean(error) || undefined,
    "aria-describedby": error || hasHint ? `${id}-description` : undefined,
  };
}

function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
      {error ? <p id={`${id}-description`} className="text-xs text-destructive">{error}</p> : hint ? <p id={`${id}-description`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Multi-select over a dictionary: popover with checkboxes, summary in the trigger. */
function MultiSelect({
  id,
  label,
  options,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  options: { id: string; label: string; color?: string }[];
  value: string[];
  onChange: (next: string[]) => void;
  error?: string;
}) {
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn("h-8 w-full justify-between font-normal", error && "border-destructive")}
            {...fieldFeedback(id, error)}
          >
            <span className="truncate">
              {value.length
                ? options.filter((option) => value.includes(option.id)).map((option) => option.label).join(", ")
                : `Select ${label.toLowerCase()}`}
            </span>
            <span className="ml-2 text-xs text-muted-foreground">{value.length}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-60 p-1">
          <ul className="max-h-60 space-y-0.5 overflow-y-auto">
            {options.map((option) => {
              const selected = value.includes(option.id);
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggle(option.id)}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-accent"
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded border",
                        selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                    >
                      {selected && <CheckIcon className="size-3" />}
                    </span>
                    {option.color && <span className="size-2 rounded-full" style={{ background: option.color }} />}
                    <span className="truncate">{option.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>
      {error && <p id={`${id}-description`} className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
