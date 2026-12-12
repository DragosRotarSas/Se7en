import { notFound } from "next/navigation";
import { getEvent } from "../../../lib/events";
import Registration from "./registration";
import styles from "./event.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events | ROSPIN" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) notFound();
  const date = event.starts_at.toLocaleString("en-GB", {
    dateStyle: "long", timeStyle: "short", timeZone: "Europe/Bucharest"
  });

  return (
    <main className={styles.page}>
      <header><strong>ROSPIN</strong> / Events</header>
      <div className={styles.grid}>
        <article>
          <img className={styles.cover} src={event.thumbnail} alt="" />
          <h1>{event.title}</h1>
          <time dateTime={event.starts_at.toISOString()}>{date} · Bucharest time</time>
          <div>{event.venue}</div>
          <p>{event.description}</p>
        </article>
        <aside>
          <Registration id={event.id} open={event.open} />
        </aside>
      </div>
    </main>
  );
}
