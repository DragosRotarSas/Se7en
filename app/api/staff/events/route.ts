import { currentCoordinator, currentStaff } from "../../../../lib/accounts";
import { errorResponse, json } from "../../../../lib/api";
import { coordinatorRoles, staffEvents } from "../../../../lib/staff";

export async function GET(request: Request) {
  try {
    if (new URL(request.url).searchParams.get("for") === "export") {
      const user = await currentCoordinator(request);
      return json(await staffEvents(user.id, coordinatorRoles));
    }
    const user = await currentStaff(request);
    return json(await staffEvents(user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
