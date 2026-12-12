import { createHash, randomBytes } from "node:crypto";
export const newMt5Token = () => randomBytes(32).toString("hex");
export const mt5TokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export function bearerHash(header: string | null): string | null {
  if (!header || header.length !== 71 || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  return /^[a-f0-9]{64}$/.test(token) ? mt5TokenHash(token) : null;
}
