import { currentUser } from "../../../lib/accounts";
import { errorResponse, json, readBody } from "../../../lib/api";
import { eventId, feedbackFor, pendingFeedback, saveFeedback } from "../../../lib/feedback";

// GET /api/feedback            → the event to ask about now, if any
// GET /api/feedback?event=<id> → whether this person can rate that event, and their answer
export async function GET(request: Request) {
  try {
    const user = await currentUser(request);
    const event = new URL(request.url).searchParams.get("event");
    return json(event
      ? await feedbackFor(user.id, eventId(event))
      : { pending: await pendingFeedback(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

// POST { eventId, rating, comment } saves an answer; POST { eventId, skip: true } dismisses the prompt.
export async function POST(request: Request) {
  try {
    const user = await currentUser(request);
    return json(await saveFeedback(user.id, await readBody(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
