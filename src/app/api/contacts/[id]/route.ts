import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// DELETE /api/contacts/[id]
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const { id } = await params;
    const contact = await db.contact.findUnique({ where: { id } });
    if (!contact) return notFound("Contact not found");
    await db.contact.delete({ where: { id } });
    return ok({ ok: true });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
