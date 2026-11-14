import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";

// Auth.js reads the session cookie through its own request handling, which Next
// does not see as a request-time API. Without `connection()` the GET handler is
// prerendered at build time — and in a Docker build the database is not there.
async function handle(request: NextRequest, method: "GET" | "POST") {
  await connection();
  return method === "GET" ? handlers.GET(request) : handlers.POST(request);
}

export async function GET(request: NextRequest) {
  return handle(request, "GET");
}

export async function POST(request: NextRequest) {
  await connection();

  // Only the credentials callback is limited — csrf/session/signout stay free.
  // The per-email bucket is the brute-force defence (10 attempts / 15 min); the
  // per-IP one is a generous backstop so a whole office behind one address does
  // not lock itself out. The body is cloned because Auth.js still needs to read it.
  if (request.nextUrl.pathname.endsWith("/callback/credentials")) {
    try {
      enforceRateLimit(`login:ip:${clientIp(request)}`, 300, 15 * 60_000);
      const form = await request.clone().formData().catch(() => null);
      const email = String(form?.get("email") ?? "").trim().toLowerCase();
      if (email) enforceRateLimit(`login:email:${email}`, 10, 15 * 60_000);
    } catch (error) {
      return errorResponse(error);
    }
  }

  return handlers.POST(request);
}