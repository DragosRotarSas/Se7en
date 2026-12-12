import type { PoolClient } from "pg";
import { database } from "./rospin-db";

// Temporary server implementation for module 6. Never accept these values from a public form.
export async function awardPoints(
  userId: string, points: number, reason: string, source: string,
  sourceId: string | number, idempotencyKey: string,
  db: Pick<PoolClient, "query"> = database(),
) {
  const parts = idempotencyKey.split(":");
  if (parts.length !== 3 || !parts[0] || parts[1] !== String(sourceId) || parts[2] !== userId) {
    throw new Error("Expected source:id:user as the idempotency key");
  }
  const result = await db.query<{ id: string }>(
    `INSERT INTO "PointTransaction"
       ("userId", points, reason, source, "sourceId", "idempotencyKey")
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT ("idempotencyKey") DO NOTHING RETURNING id`,
    [userId, points, reason, source, String(sourceId), idempotencyKey]
  );
  return { awarded: result.rowCount === 1, transactionId: result.rows[0]?.id ?? null };
}
