import { MIMEType } from "node:util";
import { TranscribeResponse } from "@sva/contracts";
import { errorResponse, proxyJson, readBoundedBody } from "../../../lib/proxy";
import { cloudUpstreamHeaders } from "../../../lib/voice/upstreamHeaders";

const MAX_MULTIPART_BYTES = 20 * 1024 * 1024 + 64 * 1024;
// Leave time for the API's structured timeout response to reach the proxy.
const TRANSCRIBE_TIMEOUT_MS = 125_000;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function multipartContentType(request: Request): string | null {
  const contentType = request.headers.get("content-type");
  if (!contentType) return null;

  try {
    const mediaType = new MIMEType(contentType);
    const boundary = mediaType.params.get("boundary");
    if (mediaType.essence === "multipart/form-data" && boundary && boundary.length <= 70) {
      return contentType;
    }
  } catch {
    return null;
  }
  return null;
}

export async function POST(request: Request): Promise<Response> {
  const contentType = multipartContentType(request);
  if (!contentType) {
    return errorResponse("UNSUPPORTED_MEDIA", "Send the recording as multipart form data.", 415, false);
  }
  const cloud = cloudUpstreamHeaders(request);
  if (!cloud.ok) return errorResponse("INVALID_INPUT", "The Sarvam key is not valid.", 400, false);

  const body = await readBoundedBody(request, MAX_MULTIPART_BYTES).catch(() =>
    errorResponse("INVALID_INPUT", "The recording upload could not be read.", 400, false),
  );
  if (body instanceof Response) return body;

  return proxyJson(TranscribeResponse, {
    path: "/v1/transcribe",
    init: { method: "POST", headers: { "content-type": contentType, ...cloud.headers }, body, signal: request.signal },
    timeoutMs: TRANSCRIBE_TIMEOUT_MS,
  });
}
