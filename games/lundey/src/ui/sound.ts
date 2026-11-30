// Gobble Gobble's sounds, made with Web Audio from square, triangle and noise voices like an old sound chip. There are
// no sound files. Every tune and effect here was written for this game.
import type { GameEvent } from "../engine/game";

/** A note: a MIDI number (0 for a rest) and its length in eighths. */
type Note = [number, number];

/** The start tune: a jaunty sea-shanty phrase, about four seconds. */
const START_TUNE: Note[] = [
  [64, 1], [67, 1], [69, 1], [67, 1], [64, 1], [62, 1], [60, 2],
  [62, 1], [64, 1], [67, 2], [69, 1], [72, 1], [69, 2],
  [67, 1], [64, 1], [62, 1], [64, 1], [67, 1], [69, 1], [67, 2],
  [72, 3], [0, 1],
];
const START_BASS: Note[] = [[48, 4], [55, 4], [53, 4], [48, 4], [45, 4], [43, 4], [48, 4], [0, 2]];
/** The interlude tune: a little reel. */
const REEL: Note[] = [
  [69, 1], [71, 1], [72, 1], [74, 1], [76, 2], [74, 1], [72, 1], [71, 1], [69, 1], [67, 2], [69, 2], [0, 2],
  [72, 1], [74, 1], [76, 1], [77, 1], [79, 2], [76, 1], [74, 1], [72, 2], [71, 2], [69, 4],
];
const CLEAR_TUNE: Note[] = [[72, 1], [76, 1], [79, 1], [84, 3]];
const EXTRA_TUNE: Note[] = [[84, 1], [88, 1], [91, 1], [84, 1], [88, 1], [91, 1], [96, 2]];

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private gulp = 0;
  private hum: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;

  /** Browsers start audio only after a key or a touch. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private voice(type: OscillatorType, freq: number, start: number, length: number, volume = 0.5, slideTo?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, start + length);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.setValueAtTime(volume, start + length * 0.7);
    gain.gain.linearRampToValueAtTime(0, start + length);
    osc.connect(gain).connect(this.master!);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  private noise(start: number, length: number, volume = 0.3): void {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x3fffffff - 1) * (1 - i / d.length); }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = buf;
    src.connect(gain).connect(this.master!);
    src.start(start);
  }

  private tune(notes: Note[], eighth: number, type: OscillatorType = "square", volume = 0.35, at = 0): number {
    let t = (at || this.ctx!.currentTime) + 0.02;
    for (const [midi, len] of notes) {
      if (midi) this.voice(type, hz(midi), t, len * eighth * 0.92, volume);
      t += len * eighth;
    }
    return t;
  }

  private ready(): boolean { return this.on && !!this.ctx && this.ctx.state === "running"; }

  play(e: GameEvent): void {
    if (!this.ready()) return;
    const now = this.ctx!.currentTime;
    switch (e) {
      case "start":
        this.tune(START_TUNE, 0.15);
        this.tune(START_BASS, 0.15, "triangle", 0.5);
        break;
      case "eel": {
        // A two-note gulp that alternates, so a row of eels goes "gob-ble gob-ble".
        const up = this.gulp++ % 2 === 0;
        this.voice("triangle", up ? 392 : 523, now, 0.05, 0.6, up ? 523 : 392);
        break;
      }
      case "feather":
        for (let i = 0; i < 4; i++) this.voice("square", hz(76 + i * 4), now + i * 0.04, 0.05, 0.3);
        break;
      case "rout":
        this.voice("square", 220, now, 0.25, 0.35, 1760);
        this.voice("triangle", 110, now, 0.25, 0.4, 880);
        break;
      case "treat":
        this.voice("square", hz(84), now, 0.08, 0.3);
        this.voice("square", hz(91), now + 0.08, 0.16, 0.3);
        break;
      case "treatShown":
        this.voice("triangle", hz(79), now, 0.06, 0.3);
        break;
      case "extra":
        this.tune(EXTRA_TUNE, 0.07, "square", 0.25);
        break;
      case "caught":
        this.stopHum();
        break;
      case "fall": {
        // A wobbling tumble downwards, then a bump.
        for (let i = 0; i < 8; i++) this.voice("square", hz(79 - i * 3), now + i * 0.13, 0.12, 0.3, hz(76 - i * 3));
        this.noise(now + 1.1, 0.2, 0.4);
        break;
      }
      case "clear":
        this.stopHum();
        this.tune(CLEAR_TUNE, 0.1);
        break;
      case "interlude":
        this.tune(REEL, 0.12, "square", 0.3);
        this.tune([[45, 4], [52, 4], [48, 4], [43, 4], [45, 4], [52, 4], [45, 4]], 0.12, "triangle", 0.45);
        break;
      case "over":
        this.stopHum();
        this.tune([[67, 2], [64, 2], [60, 2], [55, 4]], 0.14, "triangle", 0.5);
        break;
      case "pause":
        this.stopHum();
        break;
      default:
        break;
    }
  }

  /**
   * The background while playing: the sea's low pulse, quicker as the eels run out; a high wavering tern cry while the
   * terns mob; a fast trill while a routed hunter runs home. Called every step; `mood` says which.
   */
  background(mood: "none" | "sea" | "terns" | "routed", eelsLeftFraction: number): void {
    if (!this.ready() || mood === "none") { this.stopHum(); return; }
    const ctx = this.ctx!;
    if (!this.hum) {
      const osc = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), gain = ctx.createGain();
      osc.type = "square";
      lfo.type = "triangle";
      depth.gain.value = 30;
      lfo.connect(depth).connect(osc.frequency);
      gain.gain.value = 0.05;
      osc.connect(gain).connect(this.master!);
      osc.start();
      lfo.start();
      this.hum = { osc, lfo, gain };
    }
    const t = ctx.currentTime;
    const { osc, lfo, gain } = this.hum;
    if (mood === "sea") {
      osc.frequency.setTargetAtTime(110 + (1 - eelsLeftFraction) * 60, t, 0.1);
      lfo.frequency.setTargetAtTime(2 + (1 - eelsLeftFraction) * 4, t, 0.1);
      gain.gain.setTargetAtTime(0.05, t, 0.05);
    } else if (mood === "terns") {
      osc.frequency.setTargetAtTime(880, t, 0.05);
      lfo.frequency.setTargetAtTime(9, t, 0.05);
      gain.gain.setTargetAtTime(0.035, t, 0.05);
    } else {
      osc.frequency.setTargetAtTime(1320, t, 0.03);
      lfo.frequency.setTargetAtTime(18, t, 0.03);
      gain.gain.setTargetAtTime(0.04, t, 0.05);
    }
  }

  stopHum(): void {
    if (!this.hum) return;
    try { this.hum.osc.stop(); this.hum.lfo.stop(); } catch { /* already stopped */ }
    this.hum = null;
  }
}
