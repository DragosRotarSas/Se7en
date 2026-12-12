import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import sharp from "sharp";
import { Problem } from "./api";
import { maxPhotos, maxUploadBytes, photoTypes } from "./event-options";

type Photo = { src: string; upload?: { id: string; bytes: Buffer } };

// Strings refer to existing photos. Only retain paths belonging to this event.
export async function preparePhotos(entries: FormDataEntryValue[]): Promise<Photo[]> {
  const photos: Photo[] = [];
  let size = 0;
  if (entries.length > maxPhotos) throw new Problem("photoLimit");
  for (const entry of entries) {
    if (typeof entry === "string") {
      photos.push({ src: entry });
      continue;
    }
    size += entry.size;
    if (size > maxUploadBytes) throw new Problem("photoLimit");
    if (!photoTypes.includes(entry.type)) throw new Problem("invalidPhoto");
    try {
      const image = sharp(await entry.arrayBuffer(), { limitInputPixels: 50_000_000 });
      const { format } = await image.metadata();
      if (!photoTypes.includes("image/" + format)) throw new Problem("invalidPhoto");
      const bytes = await image.rotate().resize(2000, 2000, {
        fit: "inside", withoutEnlargement: true,
      }).webp({ quality: 85 }).toBuffer();
      const id = randomUUID();
      photos.push({ src: "/api/photos/" + id, upload: { id, bytes } });
    } catch {
      throw new Problem("invalidPhoto");
    }
  }
  return photos;
}

export async function storePhotos(db: PoolClient, eventId: number, photos: Photo[]) {
  await db.query(`DELETE FROM "EventPhoto" WHERE "eventId"=$1
    AND NOT (('/api/photos/' || id::text) = ANY($2::text[]))`, [eventId, photos.map(p => p.src)]);
  for (const { upload } of photos) {
    if (upload) await db.query('INSERT INTO "EventPhoto" (id,"eventId",image) VALUES ($1,$2,$3)',
      [upload.id, eventId, upload.bytes]);
  }
}
