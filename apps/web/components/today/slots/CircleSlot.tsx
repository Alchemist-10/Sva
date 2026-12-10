import { StatusPillList } from "@/components/circle/StatusPill";
import { useAccount } from "@/lib/account/useAccount";

// The care circle on Today. Only a signed-in account has a circle; everything else renders nothing,
// so Today is unchanged for people who never sign in.
export function CircleSlot() {
  const { status } = useAccount();
  if (status !== "signed_in") return null;
  return <StatusPillList />;
}
