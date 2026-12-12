import { currentUser } from "../../../lib/accounts";
import { errorResponse, json, readBody } from "../../../lib/api";
import { beginAttendance, finishAttendance } from "../../../lib/attendance";

export async function POST(request: Request) {
  try {
    const { code } = await readBody(request);
    return json(await beginAttendance(code));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await currentUser(request);
    const { claim } = await readBody(request);
    return json(await finishAttendance(claim, user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
