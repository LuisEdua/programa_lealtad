import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { internalUsers, syncRuns } from "@/db/schema";

/** Últimas corridas de sincronización para mostrarlas en el panel. */
export async function listarCorridas(limite = 20) {
  return getDb()
    .select({
      id: syncRuns.id,
      source: syncRuns.source,
      startedBy: internalUsers.name,
      startedAt: syncRuns.startedAt,
      finishedAt: syncRuns.finishedAt,
      requests: syncRuns.requests,
      status: syncRuns.status,
      summary: syncRuns.summary,
    })
    .from(syncRuns)
    .leftJoin(internalUsers, eq(internalUsers.id, syncRuns.startedBy))
    .orderBy(desc(syncRuns.startedAt))
    .limit(limite);
}
