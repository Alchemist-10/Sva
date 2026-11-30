import { SpeakRequest } from "@sva/contracts";
import { readBoundedBody } from "@/lib/proxy";
import { forwardSpeak, speakError } from "@/lib/voice/speakProxy";
import { cloudUpstreamHeaders } from "@/lib/voice/upstreamHeaders";

export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 4 * 1024;

export async function POST(req: Request): Promise<Response> {
  const body = await readBoundedBody(req, 64 * 1024);
  if (body instanceof Response) return body;
  if (body.byteLength > MAX_REQUEST_BYTES) return speakError("INVALID_INPUT", "Text is too long.", 413);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return speakError("INVALID_INPUT", "Request was not valid.", 422);
  }
  const parsed = SpeakRequest.safeParse(json);
  if (!parsed.success) return speakError("INVALID_INPUT", "Request was not valid.", 422);
  const cloud = cloudUpstreamHeaders(req);
  if (!cloud.ok) return speakError("INVALID_INPUT", "The Sarvam key is not valid.", 400);
  return forwardSpeak(parsed.data, req.signal, cloud.headers);
}
