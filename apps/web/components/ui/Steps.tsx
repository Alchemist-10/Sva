"use client";

import { Volume2 } from "lucide-react";
import { useT } from "@/lib/i18n/context";

export function Steps({ at, of }: { at: number; of: number }) {
  const t = useT();
  return (
    <div
      className="steps"
      aria-label={t("today.sheet.step", { at, of })}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={of}
      aria-valuenow={at}
    >
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < at ? "step-dot step-dot-on" : "step-dot"} />
      ))}
    </div>
  );
}

type FlowProps = {
  steps: readonly string[];
  currentIndex: number;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  backLabel?: string;
  nextDisabled?: boolean;
  // Receives the current prompt so the caller can speak it; the button is hidden when absent.
  onSpeakStep?: (prompt: string) => void;
  // Rendered on the last step as the review summary before the user confirms.
  confirmSummary?: React.ReactNode;
  // One decision slot per step: the caller renders the control for the current step.
  children: React.ReactNode;
};

export function StepFlow({
  steps,
  currentIndex,
  onBack,
  onNext,
  nextLabel,
  backLabel,
  nextDisabled,
  onSpeakStep,
  confirmSummary,
  children,
}: FlowProps) {
  const t = useT();
  const total = steps.length;
  const at = Math.min(Math.max(currentIndex, 0), Math.max(total - 1, 0));
  const last = at === total - 1;
  const prompt = steps[at] ?? "";
  return (
    <div className="steps-flow">
      <p className="steps-flow-counter" aria-live="polite">
        {t("ux.step.counter", { at: at + 1, of: total })}
      </p>
      <Steps at={at + 1} of={total} />
      <p className="steps-flow-prompt">{prompt}</p>
      {onSpeakStep && (
        <button type="button" className="steps-flow-speak" onClick={() => onSpeakStep(prompt)}>
          <Volume2 size={18} strokeWidth={1.75} aria-hidden="true" />
          {t("ux.step.readAloud")}
        </button>
      )}
      <div className="steps-flow-slot">{children}</div>
      {last && confirmSummary && <div className="steps-flow-summary">{confirmSummary}</div>}
      <div className="steps-flow-nav">
        {onBack && at > 0 && (
          <button type="button" className="steps-flow-back" onClick={onBack}>
            {backLabel ?? t("ux.step.back")}
          </button>
        )}
        <button type="button" className="steps-flow-next" onClick={onNext} disabled={nextDisabled}>
          {nextLabel ?? (last ? t("ux.step.confirm") : t("ux.step.next"))}
        </button>
      </div>
    </div>
  );
}
