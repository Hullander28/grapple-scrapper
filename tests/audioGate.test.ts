import { describe, expect, it } from "vitest";
import { leaveAudioAction, shouldResumeAudio } from "../src/game/audioGate";

describe("audio lifecycle", () => {
  it("resumes only when the page is visible, unmuted, and not held", () => {
    expect(shouldResumeAudio({ hidden: false, muted: false, held: false, closed: false })).toBe(true);
    expect(shouldResumeAudio({ hidden: true, muted: false, held: false, closed: false })).toBe(false);
    expect(shouldResumeAudio({ hidden: false, muted: true, held: false, closed: false })).toBe(false);
    expect(shouldResumeAudio({ hidden: false, muted: false, held: true, closed: false })).toBe(false);
    expect(shouldResumeAudio({ hidden: false, muted: false, held: false, closed: true })).toBe(false);
  });

  it("suspends on hide, blur, and freeze", () => {
    expect(leaveAudioAction("hidden")).toBe("suspend");
    expect(leaveAudioAction("blur")).toBe("suspend");
    expect(leaveAudioAction("freeze")).toBe("suspend");
  });

  it("closes the context when the page is left", () => {
    expect(leaveAudioAction("pagehide")).toBe("close");
    expect(leaveAudioAction("beforeunload")).toBe("close");
  });

  it("silences gameplay audio on pause and title", () => {
    expect(leaveAudioAction("pause")).toBe("silence");
    expect(leaveAudioAction("title")).toBe("silence");
  });
});
