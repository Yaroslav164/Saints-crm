type BundleTotals = {
  budgetSpent: number;
  revenue: number;
  clicks: number;
  conversions: number;
};

type DailyMetric = {
  spent: number;
  revenue: number;
  clicks: number;
  conversions: number;
};

export const MAX_BUNDLE_COUNTER = 2_147_483_647;

const emptyTotals = { budgetSpent: 0, revenue: 0, clicks: 0, conversions: 0 };

export function bundleMetricChange(after: BundleTotals, before: BundleTotals) {
  const change = {
    spent: after.budgetSpent - before.budgetSpent,
    revenue: after.revenue - before.revenue,
    clicks: after.clicks - before.clicks,
    conversions: after.conversions - before.conversions,
  };
  return Object.values(change).some((value) => value !== 0) ? change : undefined;
}

export function initialBundleMetric(totals: BundleTotals & { metricDate?: string }) {
  const change = bundleMetricChange(totals, emptyTotals);
  if (!totals.metricDate || !change) return undefined;
  return { date: new Date(totals.metricDate), ...change };
}

export function applyBundleMetricChange(current: DailyMetric | null, change: DailyMetric): DailyMetric | { error: string } {
  const previous = current ?? { spent: 0, revenue: 0, clicks: 0, conversions: 0 };
  const next = {
    spent: previous.spent + change.spent,
    revenue: previous.revenue + change.revenue,
    clicks: previous.clicks + change.clicks,
    conversions: previous.conversions + change.conversions,
  };

  for (const field of ["spent", "revenue"] as const) {
    // A full reversal can leave a tiny negative residual due to floating-point subtraction.
    // At the highest accepted lifetime amounts, that residual is still far below one cent.
    if (previous[field] > 0 && next[field] < 0 && next[field] >= -1e-7) next[field] = 0;
  }

  for (const field of ["spent", "revenue", "clicks", "conversions"] as const) {
    const value = next[field];
    if (!Number.isFinite(value)) return { error: "The selected day has an invalid metric." };
    // Leave other fields editable and allow positive changes to repair older negative rows.
    if (value < 0 && value < previous[field]) {
      return { error: `This day has too little recorded ${field === "spent" ? "spend" : field} for the correction. Choose the date where it was recorded.` };
    }
  }

  if ([next.clicks, next.conversions].some((value) => !Number.isInteger(value) || value > MAX_BUNDLE_COUNTER)) {
    return { error: `Daily clicks and conversions must be whole numbers up to ${MAX_BUNDLE_COUNTER}.` };
  }

  return next;
}
