"use client";

import { useRef, useState } from "react";
import { Loader2Icon, UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useImportBundles, useImportPreview } from "@/hooks/useImportBundles";
import { IMPORT_MAX_BYTES, IMPORT_MAX_LABEL } from "@/lib/validations";
import { cn, formatNumber } from "@/lib/utils";
import type { ImportResult, ImportRowOutcome, ImportVocabulary } from "@/types";

const previewNumber = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 17 });

/**
 * Import modal. A chosen file is validated on the server immediately, as a dry run, and
 * only written when the button is pressed — the preview *is* the import call with
 * `dryRun: true`. One endpoint with a flag rather than two, so what the dialog shows can
 * never disagree with what the import does.
 *
 * Nothing is parsed in the browser: the rules that decide whether a row is valid (which
 * offers exist, who may be assigned, whether conversions exceed clicks) all live on the
 * server, and a second implementation here would be a second source of truth about a file
 * the user is holding.
 */
export function ImportDialog({
  open,
  onOpenChange,
  vocabulary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vocabulary: ImportVocabulary;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRequest = useRef(0);
  const [fileName, setFileName] = useState("");
  const [fileText, setFileText] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const [skipInvalid, setSkipInvalid] = useState(true);
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [dragging, setDragging] = useState(false);

  const read = useImportPreview();
  const commit = useImportBundles((result) => {
    if (result.created > 0) {
      reset();
      onOpenChange(false);
    } else {
      setPreview(result);
    }
  });

  function reset() {
    previewRequest.current += 1;
    setFileName("");
    setFileText(null);
    setPreview(null);
    setPreviewError(null);
    setPreviewPending(false);
    setSkipInvalid(true);
    setErrorsOnly(false);
    setDragging(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  const close = () => {
    if (commit.isPending) return;
    onOpenChange(false);
    reset();
  };

  const pick = async (next: File | null | undefined) => {
    if (!next || commit.isPending) return;
    const request = ++previewRequest.current;
    setFileName(next.name);
    setFileText(null);
    setPreview(null);
    setErrorsOnly(false);
    setPreviewError(null);
    if (next.size > IMPORT_MAX_BYTES) {
      setPreviewPending(false);
      setPreviewError(`At most ${IMPORT_MAX_LABEL} per file`);
      return;
    }

    setPreviewPending(true);
    try {
      const text = await next.text();
      if (request !== previewRequest.current) return;
      const result = await read.mutateAsync({ text, skipInvalid });
      if (request !== previewRequest.current) return;
      setFileText(text);
      setPreview(result);
    } catch (error) {
      if (request === previewRequest.current) {
        setPreviewError(error instanceof Error ? error.message : "Could not read the file");
      }
    } finally {
      if (request === previewRequest.current) setPreviewPending(false);
    }
  };

  const ready = preview ? preview.rows - preview.invalid : 0;
  const skipped = preview?.invalid ?? 0;
  const blocked = skipped > 0 && !skipInvalid;
  const canImport = fileText !== null && ready > 0 && !blocked && !commit.isPending;
  const dailyRows = preview?.outcomes.filter((row) => row.writesDailyMetric).length ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
        else onOpenChange(true);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl" showCloseButton={!commit.isPending}>
        <DialogHeader>
          <DialogTitle>Import bundles from CSV</DialogTitle>
          <DialogDescription>
            Preview the values and fix any errors before creating bundles.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            id="bundle-import-file"
            tabIndex={-1}
            disabled={commit.isPending}
            onChange={(event) => {
              const next = event.target.files?.[0];
              event.target.value = "";
              void pick(next);
            }}
          />

          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!commit.isPending) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void pick(event.dataTransfer.files?.[0]);
            }}
            className={cn(
              "rounded-xl border border-dashed p-6 text-center transition-colors",
              dragging ? "border-primary bg-primary/5" : "border-border bg-card/60",
            )}
          >
            <UploadIcon className="mx-auto size-5 text-muted-foreground" />
            <p className="mt-2 break-all text-sm">{fileName || "Drop a CSV here"}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              disabled={commit.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {fileName ? "Choose another file" : "Choose file"}
            </Button>
            <p className="mt-1 text-xs text-muted-foreground">
              Required columns are Name, Offer, Angle, GEOs and Status. Up to {IMPORT_MAX_LABEL}.
            </p>
          </div>

          <p className="text-xs text-muted-foreground">
            Need the column list?{" "}
            <a
              href="/api/bundles/import/template"
              download
              className="text-primary underline-offset-4 hover:underline"
            >
              Download the template
            </a>
            . Offers, GEOs and tags must already exist in the dictionaries —{" "}
            {vocabulary.offers.length} offers, {vocabulary.geos.length} GEOs and {vocabulary.tags.length} tags are
            available.
            Set <span className="font-medium">Metric date</span> (YYYY-MM-DD) to include a row’s totals in daily reports.
            Leave it empty to save the bundle totals only.
          </p>

          {previewError && <p role="alert" className="text-sm text-destructive">{previewError}</p>}

          {previewPending && (
            <div className="space-y-2" role="status" aria-label="Checking file">
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <Summary label="Rows" value={preview.rows} />
                <Summary label="Valid" value={ready} tone="ok" />
                <Summary label="With errors" value={preview.invalid} tone={preview.invalid > 0 ? "bad" : "neutral"} />
              </div>

              {ready > 0 && !blocked && (
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  <span className="font-medium text-foreground">{formatNumber(dailyRows)}</span> {dailyRows === 1 ? "row adds" : "rows add"} daily metrics.
                  {" "}<span className="font-medium text-foreground">{formatNumber(ready - dailyRows)}</span> {ready - dailyRows === 1 ? "row saves" : "rows save"} bundle totals only.
                </p>
              )}

              {preview.columns.ignored.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Ignored columns: {preview.columns.ignored.join(", ")}.
                </p>
              )}

              {skipped > 0 && (
                <div className="flex items-center gap-2">
                  <Checkbox id="errors-only" checked={errorsOnly} onCheckedChange={(value) => setErrorsOnly(value === true)} />
                  <Label htmlFor="errors-only" className="text-xs font-normal">Show only rows with errors</Label>
                </div>
              )}

              <PreviewTable outcomes={errorsOnly && skipped > 0 ? preview.outcomes.filter((row) => !row.ok) : preview.outcomes} />

              {skipped > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="skip-invalid"
                      checked={skipInvalid}
                      onCheckedChange={(value) => setSkipInvalid(value === true)}
                      disabled={commit.isPending}
                    />
                    <Label htmlFor="skip-invalid" className="text-xs font-normal">Skip rows with errors</Label>
                  </div>
                  {blocked && <p role="status" className="text-xs text-muted-foreground">Fix all errors or enable skipping to import.</p>}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={commit.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (!canImport || fileText === null) return;
              commit.mutate({ text: fileText, dryRun: false, skipInvalid });
            }}
            disabled={!canImport}
          >
            {commit.isPending ? <Loader2Icon className="animate-spin" /> : null}
            {commit.isPending ? "Importing…" : ready > 0 && !blocked
              ? `Import ${formatNumber(ready)} row${ready === 1 ? "" : "s"}${skipped ? ` · Skip ${formatNumber(skipped)}` : ""}`
              : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PreviewTable({ outcomes }: { outcomes: ImportRowOutcome[] }) {
  return (
    <div role="region" aria-label="CSV preview" tabIndex={0} className="max-h-60 overflow-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
          <tr>
            <th scope="col" className="px-2 py-2">Line</th>
            <th scope="col" className="px-2 py-2">Bundle</th>
            <th scope="col" className="whitespace-nowrap px-2 py-2">Metric date</th>
            <th scope="col" className="px-2 py-2 text-right">Spent ($)</th>
            <th scope="col" className="px-2 py-2 text-right">Revenue ($)</th>
            <th scope="col" className="px-2 py-2 text-right">Clicks</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {outcomes.map((row) => (
            <tr key={row.line} className={cn("align-top", !row.ok && "bg-destructive/5")}>
              <th scope="row" className="px-2 py-2 text-left font-normal tabular-nums">{row.line}</th>
              <td className="min-w-32 px-2 py-2 [overflow-wrap:anywhere]">
                <span className="font-medium">{row.name || "Unnamed bundle"}</span>
                {!row.ok && (
                  <ul className="mt-1 space-y-0.5 text-destructive">
                    {Object.entries(row.errors).map(([field, message]) => <li key={field}>{field} · {message}</li>)}
                  </ul>
                )}
              </td>
              <td className="whitespace-nowrap px-2 py-2 tabular-nums">
                {row.metricDate ? (
                  <>
                    <time dateTime={row.metricDate}>{row.metricDate}</time>
                    {row.ok && !row.writesDailyMetric && <p className="text-muted-foreground">Totals only</p>}
                  </>
                ) : row.errors.metricDate ? (
                  <span className="text-destructive">Invalid date</span>
                ) : (
                  <span className="text-muted-foreground">No date</span>
                )}
              </td>
              {[row.metrics.spent, row.metrics.revenue, row.metrics.clicks].map((value, index) => (
                <td key={index} className="px-2 py-2 text-right tabular-nums">{value === null ? "—" : previewNumber.format(value)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Summary({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "ok" | "bad" }) {
  return (
    <div className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <p
        className={cn(
          "text-lg font-semibold tabular-nums",
          tone === "ok" && "text-success",
          tone === "bad" && "text-destructive",
        )}
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
