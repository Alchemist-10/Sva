import type { Metadata } from "next";
import { AccountSection } from "@/components/account/AccountSection";

export const metadata: Metadata = { title: "Account · Sva" };

export default function AccountPage() {
  return <AccountSection />;
}
