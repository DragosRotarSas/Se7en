import { currentStaff } from "../../../../lib/accounts";
import { errorResponse, json } from "../../../../lib/api";
import { staffEvents } from "../../../../lib/staff";

export async function GET(request: Request) {
  try {
    const user = await currentStaff(request);
    return json(await staffEvents(user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
