export type AudioLeaveReason = "hidden" | "blur" | "freeze" | "pagehide" | "beforeunload" | "pause" | "title";

export interface AudioGateInput {
  hidden: boolean;
  muted: boolean;
  held: boolean;
  closed: boolean;
}

export function shouldResumeAudio(input: AudioGateInput): boolean {
  return !input.hidden && !input.muted && !input.held && !input.closed;
}

export function leaveAudioAction(reason: AudioLeaveReason): "silence" | "suspend" | "close" {
  if (reason === "pagehide" || reason === "beforeunload") return "close";
  if (reason === "hidden" || reason === "blur" || reason === "freeze") return "suspend";
  return "silence";
}

export function audioContextUsable(state: string | null | undefined, closed: boolean): boolean {
  return !closed && (state === "running" || state === "suspended" || state === "interrupted");
}
