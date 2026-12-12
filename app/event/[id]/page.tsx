import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getEvent } from "../../events";
import Event from "../Event";

type Props = { params: Promise<{ id: string }> };

// One database read per request, shared by the title and the page.
const loadEvent = cache(getEvent);

// The tab shows the event's own name.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await loadEvent((await params).id);
  return { title: event ? `${event.title} | ROSPIN` : "ROSPIN" };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const event = await loadEvent(id);
  if (!event) notFound();
  return <Event key={event.id} event={event} />;
}
