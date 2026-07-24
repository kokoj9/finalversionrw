import { db } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { ok, bad, serverError } from "@/lib/api";
import { verifyPassword } from "@/lib/password";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) return bad("Email and password are required");
    const user = await db.user.findUnique({
      where: { email: String(email).toLowerCase().trim() },
      select: { id: true, email: true, name: true, role: true, clientId: true, password: true },
    });
    if (!user) return bad("Invalid email or password", 401);
    const valid = await verifyPassword(password, user.password);
    if (!valid) return bad("Invalid email or password", 401);
    await setSessionCookie(user.id);
    return ok({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      clientId: user.clientId,
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
