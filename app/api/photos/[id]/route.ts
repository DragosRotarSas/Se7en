import { database } from "../../../../lib/rospin-db";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id)) return new Response(null, { status: 404 });
  const { rows: [photo] } = await database().query(
    'SELECT p.image FROM "EventPhoto" p JOIN "ActiveEvent" e ON e.id=p."eventId" WHERE p.id=$1', [id]);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo.image, {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400, immutable" },
  });
}
