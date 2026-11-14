import { connection } from "next/server";
import { requireApiUser } from "@/lib/dal";
import { ApiError, readJson, toResponse } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { changeOwnPassword } from "@/lib/references";
import { fieldErrors, passwordChangeSchema } from "@/lib/validations";

/**
 * Self-service password change. Rate-limited per account so a stolen session
 * cannot brute-force the current password; the static `me` segment wins over
 * the `[id]` routes next to it.
 */
export async function PUT(request: Request) {
  await connection();

  return toResponse(async () => {
    const current = await requireApiUser();
    enforceRateLimit(`password:${current.id}`, 10, 15 * 60_000);

    const parsed = passwordChangeSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new ApiError(422, "Validation failed", fieldErrors(parsed.error));

    return changeOwnPassword(current, parsed.data);
  }, request);
}