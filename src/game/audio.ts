import { leaveAudioAction, shouldResumeAudio, type AudioLeaveReason } from "./audioGate";

type Voice = OscillatorNode | AudioBufferSourceNode;

export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private voices = new Set<Voice>();
  private step = 0;
  private held = false;
  private closed = false;
  muted = false;
  private theme: "title" | "stage" | "boss" | "shop" = "title";

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.silence();
    else this.resumeIfAllowed();
  }

  setHeld(held: boolean): void {
    this.held = held;
    if (held) this.silence();
    else this.resumeIfAllowed();
  }

  async unlock(): Promise<void> {
    if (this.closed || !this.ctx || this.ctx.state === "closed") this.createContext();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended" && this.canPlay()) await this.ctx.resume();
    this.resumeIfAllowed();
  }

  setTheme(theme: "title" | "stage" | "boss" | "shop"): void {
    this.theme = theme;
    this.step = 0;
  }

  leave(reason: AudioLeaveReason): void {
    const action = leaveAudioAction(reason);
    if (action === "close") this.close();
    else if (action === "suspend") this.suspend();
    else this.silence();
  }

  snapshot(): { state: string; muted: boolean; held: boolean; master: number; music: boolean; voices: number } {
    return {
      state: this.ctx?.state ?? (this.closed ? "closed" : "none"),
      muted: this.muted,
      held: this.held,
      master: this.master?.gain.value ?? 0,
      music: this.musicTimer != null,
      voices: this.voices.size,
    };
  }

  magnetFire(): void { this.blip(520, 0.08, "sawtooth"); this.noise(0.06, 0.12); }
  magnetLatch(): void { this.blip(180, 0.07, "square"); this.blip(420, 0.05, "triangle"); }
  cableZip(): void { this.blip(740, 0.05, "sawtooth"); }
  armorRip(): void { this.blip(140, 0.12, "sawtooth"); this.noise(0.16, 0.28); this.blip(880, 0.1, "square"); }
  shoot(): void { this.blip(660, 0.05, "square"); this.blip(990, 0.04, "triangle"); }
  jump(): void { this.blip(420, 0.07, "square"); this.blip(640, 0.05, "triangle"); }
  explosion(): void { this.noise(0.22, 0.4); this.blip(90, 0.18, "sawtooth"); }
  hurt(): void { this.blip(160, 0.12, "square"); }
  pickup(): void { this.blip(880, 0.06, "triangle"); this.blip(1174, 0.08, "triangle"); }
  checkpoint(): void { this.blip(523, 0.08, "triangle"); this.blip(659, 0.08, "triangle"); this.blip(784, 0.12, "triangle"); this.blip(1046, 0.1, "triangle"); }
  ui(): void { this.blip(440, 0.05, "square"); }
  buy(): void { this.blip(587, 0.07, "triangle"); this.blip(880, 0.1, "triangle"); }

  private createContext(): void {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.sfxGain.gain.value = 0.55;
    this.musicGain.connect(this.master);
    this.sfxGain.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.master.gain.value = 0;
    this.closed = false;
    this.voices.clear();
  }

  private canPlay(): boolean {
    return shouldResumeAudio({
      hidden: document.hidden,
      muted: this.muted,
      held: this.held,
      closed: this.closed || !this.ctx || this.ctx.state === "closed",
    });
  }

  private resumeIfAllowed(): void {
    if (!this.canPlay() || !this.ctx || !this.master) {
      this.silence();
      return;
    }
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(0.7, this.ctx.currentTime);
    this.master.gain.value = 0.7;
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.startMusic();
  }

  private silence(immediate = false): void {
    this.stopMusic();
    this.stopVoices();
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      if (immediate || this.ctx.state !== "running") {
        this.master.gain.setValueAtTime(0, now);
        this.master.gain.value = 0;
      } else {
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(0, now + 0.02);
      }
    }
  }

  private suspend(): void {
    this.silence(true);
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  private close(): void {
    this.silence(true);
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.closed = true;
    this.voices.clear();
    if (ctx && ctx.state !== "closed") void ctx.close();
  }

  private startMusic(): void {
    if (this.musicTimer != null || !this.canPlay()) return;
    this.musicTimer = window.setInterval(() => this.tickMusic(), 140);
  }

  private stopMusic(): void {
    if (this.musicTimer == null) return;
    window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || !this.canPlay()) return;
    const t = this.ctx.currentTime;
    const bass = this.theme === "boss" ? [55, 55, 65, 49] : this.theme === "shop" ? [98, 123, 110, 87] : [73, 73, 82, 65];
    const lead = this.theme === "boss"
      ? [220, 0, 262, 247, 220, 196, 175, 196]
      : this.theme === "shop"
        ? [392, 440, 494, 440, 392, 330, 349, 392]
        : [330, 392, 440, 392, 349, 330, 294, 330];
    const b = bass[this.step % bass.length];
    const n = lead[this.step % lead.length];
    this.tone(b, 0.13, "square", 0.18, this.musicGain, t);
    if (n) this.tone(n, 0.11, "triangle", 0.12, this.musicGain, t);
    if (this.step % 2 === 0) this.noise(0.03, 0.05, t, 1800);
    this.step++;
  }

  private blip(freq: number, dur: number, type: OscillatorType): void {
    if (!this.ctx || !this.sfxGain || !this.canPlay()) return;
    this.tone(freq, dur, type, 0.28, this.sfxGain, this.ctx.currentTime);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    dest: GainNode,
    when: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(g);
    g.connect(dest);
    this.track(osc);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private noise(dur: number, gain: number, when?: number, hp = 400): void {
    if (!this.ctx || !this.sfxGain || !this.canPlay()) return;
    const t = when ?? this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = hp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    this.track(src);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private track(voice: Voice): void {
    this.voices.add(voice);
    voice.addEventListener("ended", () => this.voices.delete(voice));
  }

  private stopVoices(): void {
    for (const voice of this.voices) {
      try { voice.stop(); } catch { /* already stopped */ }
      try { voice.disconnect(); } catch { /* already disconnected */ }
    }
    this.voices.clear();
  }
}
