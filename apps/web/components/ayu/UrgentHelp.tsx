import { URGENT_DISCLAIMER, URGENT_MESSAGE } from "@/lib/plan/urgent";

// The #25 emergency message, same text and action as RecordSymptom. Shown in
// place of everything else; nothing is saved and no question is asked.
export function UrgentHelp({ onBack }: { onBack: () => void }) {
  return (
    <div className="urgent" role="alert">
      <p className="urgent-message">{URGENT_MESSAGE}</p>
      <p>
        <a className="button button-danger" href="tel:112">
          Call 112
        </a>
      </p>
      <p className="hint">{URGENT_DISCLAIMER} Nothing was saved.</p>
      <button type="button" className="link-button" onClick={onBack}>
        Back
      </button>
    </div>
  );
}
