// Change password for the currently logged-in user.
// Works for both ADMIN and CLIENT roles.
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, serverError, validateBody } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/password";
import { log } from "@/lib/logger";
import { z } from "zod";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(100),
});

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { return bad("Invalid JSON body"); }

    const parsed = validateBody(changePasswordSchema, body);
    if (!parsed.success) return parsed.response;
    const { currentPassword, newPassword } = parsed.data;

    // Get the user with their current password hash
    const user = await db.user.findUnique({
      where: { id: session.id },
      select: { id: true, password: true, email: true },
    });
    if (!user) return unauthorized();

    // Verify current password
    const valid = await verifyPassword(currentPassword, user.password);
    if (!valid) {
      return bad("Current password is incorrect");
    }

    // Hash and save the new password
    const newHash = await hashPassword(newPassword);
    await db.user.update({
      where: { id: user.id },
      data: { password: newHash },
    });

    log.info("password_changed", { userId: user.id, email: user.email });

    return ok({ success: true, message: "Password changed successfully" });
  } catch (e) {
    log.error("unexpected_error", { route: "auth:change-password" }, e);
    return serverError("Something went wrong", { route: "auth:change-password" }, e);
  }
}
