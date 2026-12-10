import type { Metadata } from "next";
import { MedicinesView } from "./MedicinesView";

export const metadata: Metadata = { title: "Medicines · Sva" };

export default function MedicinesPage() {
  return <MedicinesView />;
}
