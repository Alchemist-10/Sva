"use client";

import { useSyncExternalStore } from "react";

const FMT = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const noop = () => () => {};

export function TodayDate() {
  const label = useSyncExternalStore(noop, () => FMT.format(new Date()), () => "");
  return <p className="date">{label}</p>;
}
