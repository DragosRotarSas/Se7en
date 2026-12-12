import { handle } from "../../../../../lib/tickets";

type Context = { params: Promise<{id:string}> };

export async function GET(request: Request, context: Context) {
  return handle(request, (await context.params).id, "status");
}

export async function POST(request:Request, context:Context) {
  return handle(request,(await context.params).id,"create");
}

export async function PATCH(request:Request, context:Context) {
  return handle(request,(await context.params).id,"status");
}

export async function DELETE(request:Request, context:Context) {
  return handle(request,(await context.params).id,"cancel");
}
