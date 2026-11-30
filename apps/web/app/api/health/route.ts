import { Health } from "@sva/contracts";
import { proxyJson } from "@/lib/proxy";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return proxyJson(Health, { path: "/health", okStatuses: [200, 503] });
}
