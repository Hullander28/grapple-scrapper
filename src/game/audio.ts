import { audioContextUsable, leaveAudioAction, shouldResumeAudio, type AudioLeaveReason } from "./audioGate";
import { musicStep, musicTempo, type MusicTheme } from "./music";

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
  musicVolume = 0.8;
  sfxVolume = 1;
  private theme: MusicTheme = "title";

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.silence();
    else this.resumeIfAllowed();
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.applyVolumes();
  }

  setHeld(held: boolean): void {
    this.held = held;
    if (held) this.silence();
    else this.resumeIfAllowed();
  }

  async unlock(): Promise<void> {
    if (this.closed || !this.ctx || this.ctx.state === "closed") this.createContext();
    if (!this.ctx || !audioContextUsable(this.ctx.state, this.closed)) return;
    if (this.ctx.state === "suspended" && this.canPlay()) {
      try { await this.ctx.resume(); } catch { /* context closed while resuming */ }
    }
    this.resumeIfAllowed();
  }

  setTheme(theme: MusicTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.step = 0;
    if (this.musicTimer != null) {
      this.stopMusic();
      this.startMusic();
    }
  }

  leave(reason: AudioLeaveReason): void {
    const action = leaveAudioAction(reason);
    if (action === "close") this.close();
    else if (action === "suspend") this.suspend();
    else this.silence();
  }

  snapshot(): { state: string; muted: boolean; held: boolean; master: number; music: boolean; voices: number; musicVolume: number; sfxVolume: number; theme: MusicTheme } {
    return {
      state: this.ctx?.state ?? (this.closed ? "closed" : "none"),
      muted: this.muted,
      held: this.held,
      master: this.master?.gain.value ?? 0,
      music: this.musicTimer != null,
      voices: this.voices.size,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      theme: this.theme,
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
  flame(): void { this.noise(0.18, 0.22, undefined, 600); this.blip(140, 0.16, "sawtooth"); }
  combo(): void { this.blip(660, 0.06, "square"); this.blip(880, 0.08, "triangle"); }
  cache(): void { this.blip(523, 0.08, "triangle"); this.blip(784, 0.1, "triangle"); this.blip(1046, 0.12, "square"); }

  private createContext(): void {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.applyVolumes();
    this.musicGain.connect(this.master);
    this.sfxGain.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.master.gain.value = 0;
    this.closed = false;
    this.voices.clear();
  }

  private applyVolumes(): void {
    if (this.musicGain) this.musicGain.gain.value = 0.22 * this.musicVolume;
    if (this.sfxGain) this.sfxGain.gain.value = 0.55 * this.sfxVolume;
  }

  private canPlay(): boolean {
    return shouldResumeAudio({
      hidden: document.hidden,
      muted: this.muted,
      held: this.held,
      closed: this.closed || !audioContextUsable(this.ctx?.state, this.closed),
    });
  }

  private resumeIfAllowed(): void {
    if (!this.canPlay() || !this.ctx || !this.master || !audioContextUsable(this.ctx.state, this.closed)) {
      this.silence();
      return;
    }
    try {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setValueAtTime(0.7, this.ctx.currentTime);
      this.master.gain.value = 0.7;
      if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
      this.startMusic();
    } catch {
      this.silence();
    }
  }

  private silence(immediate = false): void {
    this.stopMusic();
    this.stopVoices();
    if (!this.ctx || !this.master || !audioContextUsable(this.ctx.state, this.closed)) return;
    try {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      if (immediate || this.ctx.state !== "running") {
        this.master.gain.setValueAtTime(0, now);
        this.master.gain.value = 0;
      } else {
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(0, now + 0.02);
      }
    } catch {
      /* closed or never-started contexts cannot be scheduled */
    }
  }

  private suspend(): void {
    this.silence(true);
    if (this.ctx && this.ctx.state === "running" && audioContextUsable(this.ctx.state, this.closed)) {
      void this.ctx.suspend().catch(() => undefined);
    }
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
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
  }

  private startMusic(): void {
    if (this.musicTimer != null || !this.canPlay()) return;
    this.musicTimer = window.setInterval(() => this.tickMusic(), musicTempo(this.theme));
  }

  private stopMusic(): void {
    if (this.musicTimer == null) return;
    window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || !this.canPlay() || !audioContextUsable(this.ctx.state, this.closed)) return;
    const t = this.ctx.currentTime;
    const step = musicStep(this.theme, this.step);
    this.tone(step.bass, 0.13, "square", 0.18, this.musicGain, t);
    if (step.lead) this.tone(step.lead, 0.11, this.theme === "stage4" || this.theme === "endless" ? "sawtooth" : "triangle", 0.12, this.musicGain, t);
    if (step.drum) this.noise(0.04, 0.07, t, 180, this.musicGain);
    if (step.hat) this.noise(0.025, 0.04, t, 2400, this.musicGain);
    this.step++;
  }

  private blip(freq: number, dur: number, type: OscillatorType): void {
    if (!this.ctx || !this.sfxGain || !this.canPlay() || !audioContextUsable(this.ctx.state, this.closed)) return;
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
    if (!this.ctx || !audioContextUsable(this.ctx.state, this.closed)) return;
    try {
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
    } catch {
      /* closed contexts cannot create voices */
    }
  }

  private noise(dur: number, gain: number, when?: number, hp = 400, dest?: GainNode): void {
    if (!this.ctx || !this.canPlay() || !audioContextUsable(this.ctx.state, this.closed)) return;
    const target = dest ?? this.sfxGain;
    if (!target) return;
    try {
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
      g.connect(target);
      this.track(src);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch {
      /* closed contexts cannot create voices */
    }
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
