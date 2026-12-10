import { BookOpenCheck, Bell, CodeXml, HardDrive, Languages, Mic, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "About · Sva" };

const BUILT = [
  { icon: Mic, title: "Consent first", text: "Consultations are recorded only after everyone present agrees. Ayu answers out loud." },
  { icon: BookOpenCheck, title: "Nothing is trusted blindly", text: "Every instruction stays a proposal, tied to the exact words said, until you check it against the prescription." },
  { icon: HardDrive, title: "Your records stay on this device", text: "Care plans and records are kept in this browser. Sample profiles are fictional." },
  { icon: Languages, title: "Made for India", text: "English, Malayalam and Hindi. Some Malayalam and Hindi wording is still marked for review by a native speaker." },
];

const LIMITS = [
  { icon: ShieldCheck, text: "Early access with made-up information only. Sva has not been clinically validated." },
  { icon: ShieldCheck, text: "Sva is not a doctor, a diagnostic tool or an emergency service. In an emergency, call 112." },
  { icon: Mic, text: "Speech recognition makes mistakes. Check every field against the prescription before you follow it." },
  { icon: Bell, text: "Reminders show only while the app is open. Reminders for a closed app come with the Android app." },
];

const NEXT = [
  "Hands-free talk with Ayu, with natural Malayalam, Hindi and English voices",
  "Sending a voice note or audio file for review",
  "Inviting family caregivers with a care link",
  "Medicine reminders when the app is closed, on Android",
];

export default function AboutPage() {
  return (
    <>
      <PageHeader eyebrow={<p className="eyebrow">About</p>} title="About Sva" />
      <section className="welcome glass-strong about-hero">
        <p className="welcome-lead about-lead">
          People leave a doctor&apos;s visit with spoken instructions they half remember. Sva turns those words into a care plan
          you can check and follow, in your own language.
        </p>
        <p className="welcome-lead about-lead">
          Sva is in early access for invited testers, starting with families in Kerala. It works in English, Malayalam and Hindi.
          Use only made-up information, and do not rely on Sva for medical decisions.
        </p>
      </section>

      <h2 className="section-heading about-heading">What Sva does</h2>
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
