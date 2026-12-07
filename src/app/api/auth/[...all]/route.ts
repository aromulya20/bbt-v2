import { NextRequest } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { ensureDefaultAdmin, getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { GET: handler } = toNextJsHandler(getAuth());
  return handler(req);
}

export async function POST(req: NextRequest) {
  if (req.nextUrl.pathname.endsWith("/sign-in/email")) {
    try {
      await ensureDefaultAdmin();
    } catch {
      // Abaikan jika tabel belum dibuat; error akan ditangani oleh handler/setup
    }
  }
  const { POST: handler } = toNextJsHandler(getAuth());
  return handler(req);
}
