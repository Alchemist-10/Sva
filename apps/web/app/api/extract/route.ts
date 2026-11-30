import { ExtractRequest, ExtractResponse } from "@sva/contracts";
import { errorResponse, proxyJson, readBoundedBody } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Matches the API's body cap for POST /v1/extract.
const MAX_REQUEST_BYTES = 256 * 1024;
const EXTRACT_TIMEOUT_MS = 10_000;

export async function POST(req: Request): Promise<Response> {
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return errorResponse("UNSUPPORTED_MEDIA", "Send JSON.", 415, false);
  const body = await readBoundedBody(req, MAX_REQUEST_BYTES).catch(() =>
    errorResponse("INVALID_INPUT", "The transcript could not be read.", 400, false),
  );
  if (body instanceof Response) return body;
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return errorResponse("INVALID_INPUT", "Request was not valid.", 422, false);
  }
  const parsed = ExtractRequest.safeParse(json);
  if (!parsed.success) return errorResponse("INVALID_INPUT", "Request was not valid.", 422, false);
  return proxyJson(ExtractResponse, {
    path: "/v1/extract",
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data), signal: req.signal },
    timeoutMs: EXTRACT_TIMEOUT_MS,
  });
}
