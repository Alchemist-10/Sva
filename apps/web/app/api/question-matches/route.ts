import { QuestionMatchesRequest, QuestionMatchesResponse } from "@sva/contracts";
import { errorResponse, proxyJson, readBoundedBody } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return errorResponse("UNSUPPORTED_MEDIA", "Send JSON.", 415, false);
  }
  const body = await readBoundedBody(req, 256 * 1024).catch(() =>
    errorResponse("INVALID_INPUT", "The transcript could not be read.", 400, false),
  );
  if (body instanceof Response) return body;
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return errorResponse("INVALID_INPUT", "Request was not valid.", 422, false);
  }
  const parsed = QuestionMatchesRequest.safeParse(json);
  if (!parsed.success) return errorResponse("INVALID_INPUT", "Request was not valid.", 422, false);
  return proxyJson(QuestionMatchesResponse, {
    path: "/v1/question-matches",
    init: {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(parsed.data),
      signal: req.signal,
    },
    timeoutMs: 22_000,
  });
}
