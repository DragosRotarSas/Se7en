import { currentStaff } from "../../../../lib/accounts";
import { errorResponse, json, Problem, readBody } from "../../../../lib/api";
import { generateCode } from "../../../../lib/attendance";
import { validId } from "../../../../lib/events";

export { GET } from "../events/route";

export async function POST(request: Request) {
  try {
    const user = await currentStaff(request);
    const { eventId } = await readBody(request);
    if (typeof eventId !== "number" || !validId(String(eventId))) throw new Problem("invalidRequest");
    const code = await generateCode(user.id, eventId);
    return json({ ...code, origin: process.env.QR_PUBLIC_ORIGIN || null });
  } catch (error) {
    return errorResponse(error);
  }
}
