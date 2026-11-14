import { connection } from "next/server";
import { requireApiAdmin } from "@/lib/dal";
import { ApiError, readJson, toResponse } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { resetUserPassword } from "@/lib/references";
import { fieldErrors, idParamSchema, passwordResetSchema } from "@/lib/validations";

/** Admin reset of another account's password — the admin's session is the authority. */
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  await connection();

  return toResponse(async () => {
    const current = await requireApiAdmin();
    enforceRateLimit(`password-reset:${current.id}`, 30, 15 * 60_000);

    const { id } = idParamSchema.parse(await context.params);
    const parsed = passwordResetSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new ApiError(422, "Validation failed", fieldErrors(parsed.error));

    return resetUserPassword(id, parsed.data);
  }, request);
}