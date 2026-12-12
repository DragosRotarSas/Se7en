import type { Metadata } from "next";
import Home from "./Home";
import { listEvents } from "./events";

type Search = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// The tab title follows the page language (?lang=en), like the rest of the page.
export async function generateMetadata({ searchParams }: Search): Promise<Metadata> {
  const { lang } = await searchParams;
  return { title: lang === "en" ? "Events | ROSPIN" : "Evenimente | ROSPIN" };
}

export default async function Page() {
  return <Home events={await listEvents()} />;
}
