import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, serverError, parsePhoneList } from "@/lib/api";

// GET /api/contacts?clientId=...&status=...
export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    if (!clientId) return bad("clientId is required");
    if (session.role !== "ADMIN" && session.clientId !== clientId) return unauthorized();
    const status = searchParams.get("status");
    const where: Record<string, unknown> = { clientId };
    if (status) where.status = status;
    const contacts = await db.contact.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return ok(contacts);
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// POST /api/contacts -> bulk upload phones for a client
// body: { clientId, phones: "raw text or csv" }
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const body = await req.json();
    const { clientId, phones } = body;
    if (!clientId) return bad("clientId is required");
    if (session.role !== "ADMIN" && session.clientId !== clientId) return unauthorized();
    if (!phones || typeof phones !== "string") return bad("phones (string) is required");

    const parsed = parsePhoneList(phones);
    if (parsed.length === 0) return bad("No valid phone numbers found in input");

    // dedupe against existing
    const existing = await db.contact.findMany({
      where: { clientId, phone: { in: parsed.map((p) => p.phone) } },
      select: { phone: true },
    });
    const existingSet = new Set(existing.map((e) => e.phone));
    const toCreate = parsed.filter((p) => !existingSet.has(p.phone));

    if (toCreate.length > 0) {
      await db.contact.createMany({
        data: toCreate.map((p) => ({
          clientId,
          phone: p.phone,
          firstName: p.first || null,
          lastName: p.last || null,
          status: "ACTIVE",
        })),
      });
    }

    return ok({
      uploaded: toCreate.length,
      duplicates: parsed.length - toCreate.length,
      total: parsed.length,
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
