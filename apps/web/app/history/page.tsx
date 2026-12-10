import { ChartLine, ChevronRight, FileText, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Onboarding } from "@/components/Onboarding";
import { PageHeader } from "@/components/shell/AppShell";
import { TodayMeasurements } from "@/components/TodayMeasurements";
import { TodayNotes } from "@/components/TodayNotes";

export const metadata: Metadata = { title: "History · Sva" };

const LINKS = [
  { href: "/consultation", icon: MessagesSquare, title: "Consultations", meta: "Transcripts, reviews and care receipts" },
  { href: "/summary", icon: FileText, title: "Pre-visit summary", meta: "A printable copy of saved records for your next visit" },
  { href: "/readings", icon: ChartLine, title: "Readings", meta: "Your own entries, by metric" },
];

export default function HistoryPage() {
  return (
    <>
      <PageHeader title="History" />
      <Onboarding>
        <ul className="link-cards">
          {LINKS.map(({ href, icon: Icon, title, meta }) => (
            <li key={href}>
              <Link href={href} className="link-card glass">
                <span className="link-card-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={1.75} />
                </span>
                <span className="link-card-text">
                  <span className="row-title">{title}</span>
                  <span className="row-meta">{meta}</span>
                </span>
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className="link-card-chevron" />
              </Link>
            </li>
          ))}
        </ul>
        <section className="card glass" aria-label="Measurement tasks and notes">
          <TodayMeasurements />
          <TodayNotes />
        </section>
      </Onboarding>
    </>
  );
}
