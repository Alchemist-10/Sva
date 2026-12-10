import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { ProfileProvider } from "@/components/ProfileProvider";
import { AppShell } from "@/components/shell/AppShell";
import { InstallCapture } from "@/components/InstallPrompt";
import { AccountProvider } from "@/lib/account/useAccount";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sva",
  description: "Your health, in your words. A synthetic-data prototype.",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#eef1f5",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN">
      <body>
        <ProfileProvider>
          <AccountProvider>
            <AppShell>{children}</AppShell>
          </AccountProvider>
        </ProfileProvider>
        <Toaster position="top-center" toastOptions={{ className: "toast" }} />
        <InstallCapture />
      </body>
    </html>
  );
}
