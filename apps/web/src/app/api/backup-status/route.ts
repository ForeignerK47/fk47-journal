import { backupStatus } from "@/db";
import { handler, ok } from "@/server/api";
export const dynamic = "force-dynamic";
export const GET = handler(() => ok(backupStatus));
