import { connection } from "next/server";
import { listAudit } from "@/lib/audit";
import { requireApiAdmin } from "@/lib/dal";
import { ApiError, buildCsv, csvResponse, errorResponse } from "@/lib/http";
import { describeChange, fieldLabel } from "@/lib/timeline";
import { auditQuerySchema, fieldErrors } from "@/lib/validations";

const HEADERS = ["At", "Actor", "Kind", "Bundle", "Field", "Old value", "New value", "Comment"];

/**
 * The audit screen as a file: the same filters, the same human words (the timeline
 * dictionary renders values here exactly as the feed does), the same scan window —
 * beyond it the log itself is truncated, and the export cannot invent more.
 * Admin only, like the screen. Errors use the shared JSON envelope; the success
 * body is CSV, which is why this route cannot go through `toResponse`.
 */
export async function GET(request: Request) {
  await connection();

  try {
    await requireApiAdmin();
    const parsed = auditQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) throw new ApiError(422, "Invalid filters", fieldErrors(parsed.error));

    // The list caps pageSize at 100; walk the pages to cover the whole scan window.
    const first = await listAudit({ ...parsed.data, page: 1, pageSize: 100 });
    const items = [...first.items];
    for (let page = 2; page <= first.pageCount; page += 1) {
      const next = await listAudit({ ...parsed.data, page, pageSize: 100 });
      items.push(...next.items);
    }

    const csv = buildCsv(
      HEADERS,
      items.map((entry) => {
        if (entry.kind === "comment") {
          return [entry.at, entry.actor.label, "comment", entry.bundle.label, "", "", "", entry.text ?? ""];
        }
        const described = describeChange(entry.field ?? "", entry.oldValue, entry.newValue);
        return [
          entry.at,
          entry.actor.label,
          "change",
          entry.bundle.label,
          fieldLabel(entry.field ?? ""),
          described.from ?? "",
          described.to,
          "",
        ];
      }),
    );

    return csvResponse(`audit-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  } catch (error) {
    return errorResponse(error);
  }
}