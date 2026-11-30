import { IntentRequest, IntentResponse } from "@sva/contracts";
import { errorResponse, proxyJson, readBoundedBody } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 4 * 1024;

// Same-origin proxy for the bounded intent rules (#19). The request is checked
// against the contract before it leaves the web server and the reply must be a
// contract IntentResponse; nothing on this path can write a record.
export async function POST(req: Request): Promise<Response> {
  const body = await readBoundedBody(req, MAX_REQUEST_BYTES);
  if (body instanceof Response) {
    return body.status === 413 ? errorResponse("INVALID_INPUT", "Ask a shorter question.", 413, false) : body;
  }
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return errorResponse("INVALID_INPUT", "Request was not valid.", 422, false);
  }
  const parsed = IntentRequest.safeParse(json);
  if (!parsed.success) return errorResponse("INVALID_INPUT", "Request was not valid.", 422, false);
  return proxyJson(IntentResponse, {
    path: "/v1/intent",
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data), signal: req.signal },
  });
}
