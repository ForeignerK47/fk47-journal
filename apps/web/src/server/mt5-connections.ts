import { getSetting, setSetting } from "./settings";
import { bearerHash, mt5TokenHash, newMt5Token } from "./mt5-token";
export interface Mt5Binding {
  accountId: string;
  login: string;
  server: string;
  offset: number;
  zone?: string;
  hash: string;
}
const KEY = "mt5ConnectionsV1";
export const mt5Bindings = (): Mt5Binding[] => JSON.parse(getSetting(KEY) ?? "[]");
export function authenticateMt5(header: string | null) {
  const hash = bearerHash(header);
  return hash ? mt5Bindings().find((b) => b.hash === hash) : undefined;
}
export function saveMt5Binding(binding: Omit<Mt5Binding, "hash">) {
  const token = newMt5Token();
  setSetting(
    KEY,
    JSON.stringify([
      ...mt5Bindings().filter((b) => b.accountId !== binding.accountId),
      { ...binding, hash: mt5TokenHash(token) },
    ]),
  );
  return token;
}
export function revokeMt5Binding(accountId: string) {
  setSetting(KEY, JSON.stringify(mt5Bindings().filter((b) => b.accountId !== accountId)));
}
