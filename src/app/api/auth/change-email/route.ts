// Change email for the currently logged-in user.
// Works for both ADMIN and CLIENT roles.
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, serverError, validateBody } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { log } from "@/lib/logger";
import { z } from "zod";

const changeEmailSchema = z.object({
  password: z.string().min(1, "Password is required to confirm"),
  newEmail: z.string().email("Invalid email address"),
});

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { return bad("Invalid JSON body"); }

    const parsed = validateBody(changeEmailSchema, body);
    if (!parsed.success) return parsed.response;
    const { password, newEmail } = parsed.data;

    // Get the user with their current password hash
    const user = await db.user.findUnique({
      where: { id: session.id },
      select: { id: true, password: true, email: true },
    });
    if (!user) return unauthorized();

    // Verify password (security: don't let anyone change email without confirming password)
    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      return bad("Password is incorrect");
    }

    // Check if email is already taken
    const existing = await db.user.findUnique({
      where: { email: newEmail.toLowerCase().trim() },
    });
    if (existing && existing.id !== user.id) {
      return bad("That email is already in use");
    }

    // Update the email
    await db.user.update({
      where: { id: user.id },
      data: { email: newEmail.toLowerCase().trim() },
    });

    log.info("email_changed", { userId: user.id, oldEmail: user.email, newEmail });

    return ok({ success: true, message: "Email updated successfully", newEmail });
  } catch (e) {
    log.error("unexpected_error", { route: "auth:change-email" }, e);
    return serverError("Something went wrong", { route: "auth:change-email" }, e);
  }
}
