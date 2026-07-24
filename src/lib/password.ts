// Password hashing with bcryptjs.
// Uses cost factor 10 (good balance of security + speed).
import bcrypt from "bcryptjs";

const COST = 10;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  // Support legacy plaintext passwords (from the demo seed) by falling back to
  // direct comparison. This lets existing seeded logins keep working while new
  // passwords are hashed. Remove the plaintext fallback after a full migration.
  try {
    const isHash = hash.startsWith("$2a$") || hash.startsWith("$2b$") || hash.startsWith("$2y$");
    if (isHash) {
      return bcrypt.compare(plain, hash);
    }
    // Legacy plaintext
    return plain === hash;
  } catch {
    return false;
  }
}
