import type { Metadata } from "next";
import { SharingHeader, WhatFamilySees } from "@/components/circle/WhatFamilySees";
import { Onboarding } from "@/components/Onboarding";

export const metadata: Metadata = { title: "What your family sees · Sva" };

export default function SharingPage() {
  return (
    <>
      <SharingHeader />
      <Onboarding>
        <WhatFamilySees />
      </Onboarding>
    </>
  );
}
