export type AyuState = "idle" | "listening" | "thinking" | "speaking" | "happy" | "concerned" | "sleeping" | "error";

export const HAPPY_DURATION_MS = 1000;

export type AyuStateInput = {
  phase: string;
  playerState: "idle" | "loading" | "playing" | "blocked" | "error";
  urgent: boolean;
  offline: boolean;
  confirmed: boolean;
  stepError: boolean;
};

const BUSY = new Set(["stopping", "transcribing", "thinking"]);

// Priority order matters: urgent guidance must never look busy or cheerful.
export function mapVoiceToAyuState(i: AyuStateInput): AyuState {
  if (i.urgent) return "concerned";
  if (i.phase === "listening") return "listening";
  if (BUSY.has(i.phase) || i.playerState === "loading") return "thinking";
  if (i.playerState === "playing") return "speaking";
  if (i.stepError || i.phase === "error" || i.playerState === "error") return "error";
  if (i.confirmed) return "happy";
  if (i.offline) return "sleeping";
  return "idle";
}
