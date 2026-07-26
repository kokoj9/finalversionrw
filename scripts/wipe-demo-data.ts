// Wipes ALL demo data from the database so you start with a clean slate.
// Keeps only the admin user (so you can still log in).
// Run with: bun run scripts/wipe-demo-data.ts
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("Wiping all demo data...");
  console.log("(Keeping admin user so you can still log in)\n");

  const deleted = {
    activities: await db.activity.deleteMany({}),
    campaignSends: await db.campaignSend.deleteMany({}),
    campaigns: await db.campaign.deleteMany({}),
    reviews: await db.review.deleteMany({}),
    contacts: await db.contact.deleteMany({}),
    clients: await db.client.deleteMany({}),
  };

  console.log("Deleted:");
  console.log(`  Activities:     ${deleted.activities.count}`);
  console.log(`  Campaign sends: ${deleted.campaignSends.count}`);
  console.log(`  Campaigns:      ${deleted.campaigns.count}`);
  console.log(`  Reviews:        ${deleted.reviews.count}`);
  console.log(`  Contacts:       ${deleted.contacts.count}`);
  console.log(`  Clients:        ${deleted.clients.count}`);

  // Reset the admin password to something you choose
  const bcrypt = await import("bcryptjs");
  const newAdminPassword = await bcrypt.hash("admin123", 10);
  await db.user.updateMany({
    where: { role: "ADMIN" },
    data: { password: newAdminPassword },
  });

  console.log("\nAdmin login reset:");
  console.log("  Email:    admin@repengine.com");
  console.log("  Password: admin123");
  console.log("  >>> CHANGE THIS PASSWORD IMMEDIATELY after logging in <<<");
  console.log("\nDatabase is now clean. Add real clients in the Agency Admin dashboard.");
}

main()
  .catch((e) => {
    console.error("Wipe failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
