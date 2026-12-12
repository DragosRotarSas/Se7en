import { currentStaff } from "../../../../lib/accounts";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { scanOrbit } from "../../../../lib/tickets";

export async function POST(request: Request) {
  try {
    const staff = await currentStaff(request);
    return json(await scanOrbit(staff.id, await readBody(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
