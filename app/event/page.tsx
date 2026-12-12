import { redirect } from "next/navigation";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.append(name, value);
    else if (value) for (const entry of value) params.append(name, entry);
  }
  redirect(params.size ? "/?" + params.toString() : "/");
}
