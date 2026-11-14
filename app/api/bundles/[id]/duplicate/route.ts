import { connection } from "next/server";
import { duplicateBundle } from "@/lib/bundles";
import { requireApiUser } from "@/lib/dal";
import { toResponse } from "@/lib/http";
import { idParamSchema } from "@/lib/validations";

/**
 * Any signed-in member may duplicate any bundle: reads are team-wide, and the
 * copy is a new row owned by the caller — the same rule as creating by hand.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  await connection();

  return toResponse(async () => {
    const user = await requireApiUser();
    const { id } = idParamSchema.parse(await context.params);
    return duplicateBundle(user, id);
  }, request);
}