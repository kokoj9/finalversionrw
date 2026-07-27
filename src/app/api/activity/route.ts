export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    const limit = Math.min(Number(searchParams.get("limit") || 20), 100);

    const where =
      session.role === "ADMIN"
        ? clientId
          ? { clientId }
          : {}
        : { clientId: session.clientId! };

    const activities = await db.activity.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return ok(
      activities.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      }))
    );
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
