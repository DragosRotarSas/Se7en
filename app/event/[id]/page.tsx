import { savedTicket } from "../../../lib/tickets";
import { notFound } from "next/navigation";
import { getEvent } from "../../events";
import Event from "../Event";
export const metadata = { title: "Events | ROSPIN" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) notFound();
  return (
    <Event
      key={event.id}
      event={event}
      initialPass={await savedTicket(event)}
    />
  );
}
