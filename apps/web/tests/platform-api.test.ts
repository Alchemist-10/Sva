import { afterEach, describe, expect, it, vi } from "vitest";
import { apiUrl } from "../lib/platform/api";

// A string-typed alias lets the test reach the runtime guard with a path the type forbids.
const callWithRawPath = apiUrl as (path: string) => string;

describe("apiUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the path unchanged when no origin is set", () => {
    vi.stubEnv("NEXT_PUBLIC_SVA_API_ORIGIN", "");
    expect(apiUrl("/api/health")).toBe("/api/health");
  });

  it("prefixes the configured origin", () => {
    vi.stubEnv("NEXT_PUBLIC_SVA_API_ORIGIN", "https://x.example/");
    expect(apiUrl("/api/health")).toBe("https://x.example/api/health");
  });

  it("removes trailing slashes from the origin", () => {
    vi.stubEnv("NEXT_PUBLIC_SVA_API_ORIGIN", "https://x.example///");
    expect(apiUrl("/api/speak")).toBe("https://x.example/api/speak");
  });

  it("throws for a path outside /api/", () => {
    expect(() => callWithRawPath("/x")).toThrow();
  });
});
