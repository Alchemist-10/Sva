import { Bell, BookOpenCheck, CodeXml, HardDrive, Languages, Mic, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "About · Sva" };

const BUILT = [
  { icon: Mic, title: "Consent first", text: "Nothing is recorded until everyone present has agreed." },
  { icon: BookOpenCheck, title: "Nothing is trusted blindly", text: "Every instruction stays a proposal, tied to the exact words said, until you check it against the prescription." },
  { icon: HardDrive, title: "Your records stay on this device", text: "Care plans and records are kept in this browser." },
  { icon: Languages, title: "Made for India", text: "English, Malayalam and Hindi, with Ayu's Malayalam and Hindi phrases checked by a fluent speaker." },
];

const LIMITS = [
  { icon: ShieldCheck, text: "Records are fictional. Use only made-up information for now." },
  { icon: ShieldCheck, text: "Sva is not a medical device and has not been clinically validated. Do not use it for real care decisions." },
  { icon: Mic, text: "Speech recognition makes mistakes. Check every transcript and every instruction against the prescription." },
  { icon: Bell, text: "Reminders work only while the app is open in your browser. Reminders for a closed app come with the Android app." },
];

const NEXT = [
  "Hands-free talk with Ayu, and natural voices in Malayalam, Hindi and English",
  "Inviting a caregiver, with missed-dose and SOS alerts by push and Telegram",
  "Photographing prescriptions and bills into a document wallet",
  "A blood donor circle, scam checks and scheme guides",
  "Medication reminders when the app is closed, from an Android app",
];

export default function AboutPage() {
  return (
    <>
      <PageHeader eyebrow={<p className="eyebrow">About</p>} title="About Sva" />
      <section className="welcome glass-strong about-hero">
        <p className="welcome-lead about-lead">
          Sva turns what a doctor said in a visit into a care plan you can follow, in your own language. It is in early access for
          invited testers, starting in Kerala, in English, Malayalam and Hindi.
        </p>
        <p className="welcome-lead about-lead">
          The lists below say what works today, where it falls short and what comes next.
        </p>
      </section>

      <h2 className="section-heading about-heading">What we built</h2>
      <ul className="welcome-steps about-grid">
        {BUILT.map(({ icon: Icon, title, text }) => (
          <li key={title} className="welcome-step">
            <span className="welcome-step-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={1.75} />
            </span>
            <span className="row-title">{title}</span>
            <span className="row-meta">{text}</span>
          </li>
        ))}
      </ul>

      <div className="split about-split">
        <section className="card glass" aria-labelledby="limits-heading">
          <h2 id="limits-heading" className="section-heading">
            Where it falls short
          </h2>
          <ul className="icon-list">
            {LIMITS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card glass" aria-labelledby="next-heading">
          <h2 id="next-heading" className="section-heading">
            What comes next
          </h2>
          <ul className="icon-list">
            {NEXT.map((text) => (
              <li key={text}>
                <Sparkles size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Plain text, not a link: the built client makes no request to, and links no, third-party host (privacy gate). */}
      <p className="hint about-source">
        <CodeXml size={14} strokeWidth={1.75} aria-hidden="true" />
        Source code: github.com/moneytosms/Sva
      </p>
    </>
  );
}
