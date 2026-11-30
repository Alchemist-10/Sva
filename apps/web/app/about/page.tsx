import { BookOpenCheck, Cpu, CodeXml, HardDrive, Languages, Mic, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "About · Sva" };

const BUILT = [
  { icon: Mic, title: "Real voice, not a mock", text: "Consultations are recorded with consent and transcribed by Whisper. Ayu answers out loud." },
  { icon: BookOpenCheck, title: "Nothing is trusted blindly", text: "Every instruction stays a proposal, tied to the exact words said, until you check it against the prescription." },
  { icon: HardDrive, title: "Your records stay with you", text: "Care plans live in this browser. There is no account and no server database." },
  { icon: Languages, title: "Made for India", text: "English, Malayalam and Hindi, with Ayu's Malayalam and Hindi phrases checked by a fluent speaker." },
];

const LIMITS = [
  { icon: Wallet, text: "No budget for paid speech or AI APIs, so everything runs on free, open models." },
  { icon: Cpu, text: "This public demo runs on a free shared CPU. Transcription can take up to a minute; a local install is faster." },
  { icon: ShieldCheck, text: "It is a prototype with fictional data. It is not a medical device and must not be used for real care decisions." },
];

const NEXT = [
  "Better recognition for Indian languages and code-mixed speech",
  "Reminders that work when the app is closed",
  "Sharing a care plan with family, with proper accounts and encryption",
  "Testing with real patients and clinicians before any real use",
];

export default function AboutPage() {
  return (
    <>
      <PageHeader eyebrow={<p className="eyebrow">About</p>} title="Built by students, honestly" />
      <section className="welcome glass-strong about-hero">
        <p className="welcome-lead about-lead">
          We are a small team of college students. Sva started as our idea for the India Runs on Voice hackathon: people leave a
          doctor&apos;s visit with spoken instructions they half remember. We wanted a calm place where those words become a plan
          they can follow, in their own language.
        </p>
        <p className="welcome-lead about-lead">
          We had limited time, no funding and free hosting. This is what we could build with that, and we want to be upfront about
          what it is and is not.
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
            With more time and resources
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
