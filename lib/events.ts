import { database } from "./rospin-db";

export function validId(id: string) {
  return /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647;
}

type EventRow = {
  id: number;
  title: string;
  description: string;
  venue: string;
  thumbnail: string;
  starts_at: Date;
  open: boolean;
};

export async function getEvent(id: string) {
  if (!validId(id)) return null;
  const result = await database().query<EventRow>(
    "SELECT *, starts_at > now() AS open FROM \"Event\" WHERE id = $1", [id]
  );
  return result.rows[0] ?? null;
}
