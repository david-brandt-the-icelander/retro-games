// The Kong Climb Worker: worker/handler.ts answers every request, behind icelander.net's sign-in and
// the role games:play, which every signed-in player holds.
import { handle, type Env } from "./handler";

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return handle(req, env);
  },
};
