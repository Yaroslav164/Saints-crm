import { connection } from "next/server";
import { prisma } from "@/lib/db";

/**
 * Liveness + readiness in one cheap probe: unlike /auth/login (a static page
 * that answers 200 even with a dead database), this touches PostgreSQL, so the
 * container healthcheck goes red when the stack is actually broken. Anonymous
 * by design — a healthcheck cannot sign in — and it leaks nothing beyond up/down.
 */
export async function GET() {
  await connection();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ data: { status: "ok", db: "up" } });
  } catch {
    return Response.json({ data: { status: "degraded", db: "down" } }, { status: 503 });
  }
}