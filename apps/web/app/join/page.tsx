import type { Metadata } from "next";
import { JoinHeader, JoinScreen } from "@/components/circle/JoinScreen";

export const metadata: Metadata = { title: "Join · Sva" };

export default function JoinPage() {
  return (
    <>
      <JoinHeader />
      <JoinScreen />
    </>
  );
}
