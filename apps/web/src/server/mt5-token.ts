import { createHash, randomBytes } from "node:crypto";
export const newMt5Token = () => randomBytes(32).toString("hex");
export const mt5TokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export function bearerHash(header: string | null): string | null {
  const match = /^Bearer ([a-f0-9]{64})(?![\\s\\S])/.exec(header ?? "");
  return match ? mt5TokenHash(match[1]!) : null;
}
