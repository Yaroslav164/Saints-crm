"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CircleDollarSignIcon, PercentIcon, PiggyBankIcon, WalletIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { BuyerProfitChart } from "@/components/analytics/BuyerProfitChart";
import { OfferPerformanceChart } from "@/components/analytics/OfferPerformanceChart";
import { PeriodPicker } from "@/components/analytics/PeriodPicker";
import { StatusFunnel, funnelHeadline } from "@/components/analytics/StatusFunnel";
import { TopBundlesPanel } from "@/components/analytics/TopBundlesPanel";
import { toQuery } from "@/lib/api-client";
import { useAnalyticsByBuyer, useAnalyticsByOffer, useAnalyticsSummary, type WindowState } from "@/hooks/useAnalytics";
import { formatCurrency, formatPercent, formatNumber } from "@/lib/utils";

const DEFAULT_DAYS = "30";
const periodDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function readUrl(params: URLSearchParams): WindowState {
  const state: WindowState = {};
  for (const key of ["days", "from", "to", "order"]) {
    const value = params.get(key);
    if (value) state[key] = value;
  }
  return state;
}

/** Delta copy for a card: the same period one step back, which is what makes a number mean something. */
function delta(change: number, money = false): string {
  if (!Number.isFinite(change) || change === 0) return "flat against the previous period";
  const shown = money ? formatCurrency(Math.abs(change)) : `${Math.abs(change).toFixed(1)} pp`;
  return `${change > 0 ? "+" : "−"}${shown} vs the previous period`;
}

/**
 * Analytics screen. The period is URL state owned by the client (same contract as the
 * bundle list: the server never awaits it), and every card reads its own endpoint, so
 * switching a period re-fetches four queries instead of re-rendering a server page.
 */
export function AnalyticsView() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<WindowState>(() => readUrl(searchParams));

  const { days, from, to } = state;
  const periodState = { days, from, to };
  const summary = useAnalyticsSummary(periodState);
  const buyers = useAnalyticsByBuyer(periodState);
  const offers = useAnalyticsByOffer(periodState);

  const update = (next: WindowState) => {
    const cleaned: WindowState = {};
    for (const [key, value] of Object.entries(next)) {
      if (value) cleaned[key] = value;
    }
    setState(cleaned);
    window.history.replaceState(null, "", `/analytics${toQuery(cleaned)}`);
  };

  const data = summary.isPlaceholderData ? undefined : summary.data;
  const period = data?.window;
  const profit = data?.totals.profit ?? 0;
  const profitTone = profit > 0 ? "positive" : profit < 0 ? "negative" : "neutral";

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="space-y-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">Analytics</h1>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {period
              ? `${periodDate.formatRange(new Date(period.from), new Date(period.to))} · UTC`
              : summary.isError ? null : "Loading period…"}
          </p>
        </div>
        <PeriodPicker state={state} defaultDays={DEFAULT_DAYS} onChange={update} />
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Period totals">
        {summary.isPending || summary.isPlaceholderData ? (
          [0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-24 rounded-xl" />)
        ) : summary.isError ? (
          <p className="col-span-full text-sm text-destructive" role="alert">{summary.error.message}</p>
        ) : data?.counts.inWindow === 0 ? (
          <Card className="col-span-full border-dashed py-5 shadow-none">
            <CardHeader>
              <CardTitle>No data for this period</CardTitle>
              <CardDescription>Choose another period or record dated metrics for a bundle.</CardDescription>
            </CardHeader>
          </Card>
        ) : data ? (
          <>
            <StatsCard
              title="Profit"
              value={formatCurrency(data.totals.profit)}
              hint={delta(data.profitChange, true)}
              tone={profitTone}
              icon={<WalletIcon className="size-4" />}
            />
            <StatsCard
              title="Revenue"
              value={formatCurrency(data.totals.revenue)}
              hint={`${formatNumber(data.totals.conversions)} conversions · CR ${data.totals.cr.toFixed(2)}%`}
              icon={<CircleDollarSignIcon className="size-4" />}
            />
            <StatsCard
              title="Spent"
              value={formatCurrency(data.totals.spent)}
              hint={`${data.totals.bundles} bundle${data.totals.bundles === 1 ? "" : "s"} with recorded metrics`}
              icon={<PiggyBankIcon className="size-4" />}
            />
            <StatsCard
              title="Team ROI"
              value={formatPercent(data.totals.roi)}
              hint={data.totals.spent > 0 ? `Mean per bundle ${formatPercent(data.avgBundleRoi)}` : "No spend recorded"}
              tone={data.totals.roi > 0 ? "positive" : data.totals.roi < 0 ? "negative" : "neutral"}
              icon={<PercentIcon className="size-4" />}
            />
          </>
        ) : null}
        {data && data.totals.spent > 0 && (
          <p className="col-span-full text-xs text-muted-foreground">
            {formatPercent(data.profitableShare)} of bundles with spend were profitable in this period.
          </p>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="shadow-sm">
          <CardHeader className="px-4 pt-4 pb-2">
            <CardTitle className="text-sm">Profit by buyer</CardTitle>
          </CardHeader>
          <CardContent className="px-2 pb-3">
            {buyers.isPending || buyers.isPlaceholderData ? (
              <Skeleton className="mx-2 mb-2 h-40 rounded-lg" />
            ) : buyers.isError ? (
              <p className="px-2 text-sm text-destructive">{buyers.error.message}</p>
            ) : (
              <BuyerProfitChart rows={buyers.data.rows} />
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="px-4 pt-4 pb-2">
            <CardTitle className="text-sm">Offer performance</CardTitle>
          </CardHeader>
          <CardContent className="px-2 pb-3">
            {offers.isPending || offers.isPlaceholderData ? (
              <Skeleton className="mx-2 mb-2 h-40 rounded-lg" />
            ) : offers.isError ? (
              <p className="px-2 text-sm text-destructive">{offers.error.message}</p>
            ) : (
              <OfferPerformanceChart rows={offers.data.rows} />
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="px-4 pt-4 pb-2">
            <CardTitle className="text-sm">Current bundle statuses</CardTitle>
            <CardDescription className="text-xs">All active bundles across dates</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 px-4 pb-4">
            {summary.isPending || summary.isPlaceholderData ? (
              <Skeleton className="h-40 rounded-lg" />
            ) : !data ? (
              <p className="text-sm text-muted-foreground">Bundle statuses are unavailable.</p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">{funnelHeadline(data.funnel)}</p>
                <StatusFunnel stages={data.funnel} />
                <dl className="divide-y divide-border text-sm">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-muted-foreground">Archived</dt>
                    <dd className="tabular-nums">{data.counts.archived}</dd>
                  </div>
                </dl>
              </>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="shadow-sm">
        <CardHeader className="px-4 pt-4 pb-2">
          <CardTitle className="text-sm">Top bundles for the period</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <TopBundlesPanel state={state} onChange={update} />
        </CardContent>
      </Card>
    </div>
  );
}
