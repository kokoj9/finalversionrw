import { db } from "@/lib/db";
import { getSessionCookieHeader } from "@/lib/auth";
import { ok, bad, serverError } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { log } from "@/lib/logger";
import { z } from "zod";
import { NextResponse } from "next/server";

const loginSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: Request) {
  try {
    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { return bad("Invalid JSON body"); }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0];
      return bad(firstError ? `${firstError.path.join(".")}: ${firstError.message}` : "Invalid input");
    }
    const { email, password } = parsed.data;

    const user = await db.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { id: true, email: true, name: true, role: true, clientId: true, password: true },
    });
    if (!user) return bad("Invalid email or password", 401);
    const valid = await verifyPassword(password, user.password);
    if (!valid) return bad("Invalid email or password", 401);

    // Set cookie directly on the response (cookies().set() doesn't work with NextResponse.json)
    const cookieHeader = getSessionCookieHeader(user.id);
    const res = NextResponse.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        clientId: user.clientId,
      },
    });
    res.headers.set("Set-Cookie", cookieHeader);

    log.info("user_login", { userId: user.id, email: user.email, role: user.role });
    return res;
  } catch (e) {
    log.error("unexpected_error", { route: "auth:login" }, e);
    return serverError("Something went wrong", { route: "auth:login" }, e);
  }
}
