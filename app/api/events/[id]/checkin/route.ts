import { handle } from "../../../../../lib/tickets";

export async function POST(request:Request, context:{params:Promise<{id:string}>}) {
  return handle(request,(await context.params).id,"checkin");
}
