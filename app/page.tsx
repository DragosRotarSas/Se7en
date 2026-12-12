import Home from "./Home";
import { listEvents } from "./events";
export const metadata = { title: "Evenimente | ROSPIN" };

export default async function Page() {
  return <Home events={await listEvents()} />;
}
