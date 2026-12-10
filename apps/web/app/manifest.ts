import type { MetadataRoute } from "next";

// Static export: the route is prerendered to out/manifest.webmanifest at build time.
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sva",
    short_name: "Sva",
    description: "Your health, in your words.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#eef1f5",
    theme_color: "#2e4a67",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
