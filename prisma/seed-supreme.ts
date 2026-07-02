/**
 * Seed script for the initial LogicPay Supreme Admin.
 *
 * Run with: `bun prisma/seed-supreme.ts`
 *
 * Idempotent: if a SupremeAdmin with username `logicpay_root` already exists,
 * the script logs and exits without re-creating. Otherwise it inserts one row
 * with a bcrypt cost-14 hash of `LogicPayRoot@2026` and permissionLevel=3 (root).
 */
import { db } from "../src/lib/db";
import bcrypt from "bcryptjs";

const USERNAME = "logicpay_root";
const FULL_NAME = "LogicPay Root Admin";
const PASSWORD = "LogicPayRoot@2026";
const BCRYPT_COST = 14; // Supreme admins use cost 14 (tenant admins use 12)
const PERMISSION_LEVEL = 3; // root

async function main(): Promise<void> {
  const existing = await db.supremeAdmin.findUnique({
    where: { username: USERNAME },
  });
  if (existing) {
    console.log(
      `Supreme Admin already exists: ${USERNAME} (id=${existing.id}) — skipping seed.`,
    );
    return;
  }

  const hashedPassword = await bcrypt.hash(PASSWORD, BCRYPT_COST);

  const admin = await db.supremeAdmin.create({
    data: {
      username: USERNAME,
      fullName: FULL_NAME,
      hashedPassword,
      telegramId: "0", // placeholder — set later via the supreme admin UI
      permissionLevel: PERMISSION_LEVEL,
    },
  });

  console.log(`Seeded Supreme Admin: ${admin.username} / ${PASSWORD}`);
  console.log(`  id              = ${admin.id}`);
  console.log(`  fullName        = ${admin.fullName}`);
  console.log(`  permissionLevel = ${admin.permissionLevel} (root)`);
  console.log(`  telegramId      = ${admin.telegramId} (placeholder)`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
