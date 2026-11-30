import { Capabilities } from "@sva/contracts";
import { proxyJson } from "@/lib/proxy";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return proxyJson(Capabilities, { path: "/v1/capabilities" });
}
