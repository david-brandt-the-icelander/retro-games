// King Kong's sound: square, triangle and noise voices made with Web Audio, like an arcade sound board.
// Every tune and effect here was written for this game (docs/DESIGN.md, "Sound"): the four stage loops,
// the hammer loop and the jingles are new melodies, given below as MIDI note numbers.
import type { Kind } from "../engine/levels";

type Note = [midi: number, beats: number];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Short tunes, as [note, length in sixteenths]; 0 is a rest. */
const JINGLES: Record<string, Note[]> = {
  start: [[60, 1], [64, 1], [67, 1], [72, 2], [0, 1], [67, 1], [72, 1], [76, 4]],
  interlude: [[67, 1], [69, 1], [71, 1], [74, 2], [71, 1], [74, 1], [79, 3]],
  clear: [[72, 1], [76, 1], [79, 1], [84, 2], [79, 1], [84, 4]],
  finale: [[60, 2], [64, 2], [67, 2], [72, 2], [76, 2], [79, 2], [84, 3], [79, 1], [84, 2], [88, 6]],
  death: [[76, 1], [75, 1], [74, 1], [73, 1], [72, 1], [71, 1], [70, 1], [69, 1], [0, 2], [45, 2], [40, 4]],
  over: [[64, 3], [60, 3], [57, 3], [52, 6]],
  hiscore: [[72, 1], [74, 1], [76, 1], [79, 2], [76, 1], [79, 1], [84, 5]],
  extra: [[84, 1], [88, 1], [91, 1], [96, 3]],
  hammer: [[72, 1], [79, 2]],
  hammerdone: [[79, 1], [72, 2]],
};

/** One bar of eight steps per stage: a bass note, and whether a tick sounds above it. */
const LOOPS: Record<Kind, number[]> = {
  girders: [45, 45, 52, 45, 48, 45, 52, 50],
  conveyors: [43, 50, 43, 50, 46, 53, 46, 53],
  elevators: [48, 55, 52, 55, 47, 55, 50, 55],
  rivets: [40, 47, 52, 47, 41, 48, 53, 48],
};
const HAMMER_LOOP = [72, 76, 72, 79, 72, 76, 74, 79];

export class Sound {
  muted = false;
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private busyUntil = 0;

  unlock(): void {
    if (this.ac) {
      if (this.ac.state === "suspended") void this.ac.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ac.destination);
      const len = this.ac.sampleRate * 0.5;
      this.noise = this.ac.createBuffer(1, len, this.ac.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ac = null;
    }
  }

  private ready(): AudioContext | null {
    return this.muted || !this.ac || !this.master ? null : this.ac;
  }

  tone(freq: number, dur: number, type: OscillatorType = "square", vol = 0.08, at = 0, slideTo = 0): void {
    const ac = this.ready();
    if (!ac || !this.master) return;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.linearRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(dur: number, vol = 0.08, at = 0, high = false): void {
    const ac = this.ready();
    if (!ac || !this.master || !this.noise) return;
    const t = ac.currentTime + at;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const f = ac.createBiquadFilter();
    f.type = high ? "highpass" : "lowpass";
    f.frequency.value = high ? 2000 : 900;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  /** Plays a jingle; the stage loop rests while it lasts. Returns its length in seconds. */
  jingle(name: string, step = 0.075): number {
    const notes = JINGLES[name];
    if (!notes || !this.ac) return 0;
    let at = 0;
    for (const [m, beats] of notes) {
      const d = beats * step;
      if (m > 0) {
        this.tone(hz(m), d * 0.9, "square", 0.07, at);
        this.tone(hz(m - 12), d * 0.9, "triangle", 0.09, at);
      }
      at += d;
    }
    this.busyUntil = this.ac.currentTime + at;
    return at;
  }

  /** One step of the stage's loop (the page calls it eight times a bar). */
  music(kind: Kind, beat: number, hurry: boolean, hammer: boolean): void {
    if (!this.ac || this.ac.currentTime < this.busyUntil) return;
    if (hammer) {
      this.tone(hz(HAMMER_LOOP[beat % 8]), 0.06, "square", 0.05);
      return;
    }
    const bass = LOOPS[kind][beat % 8];
    this.tone(hz(bass), hurry ? 0.07 : 0.11, "triangle", 0.13);
    if (beat % 2 === 1) this.tone(hz(bass + 24), 0.03, "square", 0.025);
  }

  step(): void {
    this.tone(180, 0.02, "square", 0.02);
  }

  /** The sound for an engine event (game.events). */
  event(e: string): void {
    switch (e) {
      case "jump":
        this.tone(330, 0.12, "square", 0.05, 0, 660);
        break;
      case "land":
        this.tone(110, 0.04, "triangle", 0.08);
        break;
      case "over":
        this.tone(hz(76), 0.05, "square", 0.06);
        this.tone(hz(79), 0.05, "square", 0.06, 0.05);
        this.tone(hz(84), 0.08, "square", 0.06, 0.1);
        break;
      case "smash":
        this.hiss(0.18, 0.12);
        this.tone(160, 0.12, "square", 0.06, 0, 60);
        break;
      case "item":
        this.tone(hz(81), 0.06, "square", 0.06);
        this.tone(hz(86), 0.1, "square", 0.06, 0.06);
        break;
      case "rivet":
        this.tone(700, 0.08, "square", 0.06, 0, 220);
        break;
      case "throw":
        this.tone(90, 0.12, "triangle", 0.12, 0, 60);
        break;
      case "ladderdrum":
        this.tone(70, 0.08, "triangle", 0.08);
        break;
      case "bounce":
        this.tone(140, 0.06, "triangle", 0.08);
        break;
      case "furnace":
        this.hiss(0.3, 0.06);
        break;
      case "spark":
        this.hiss(0.12, 0.04, 0, true);
        this.tone(900, 0.06, "square", 0.03, 0, 1500);
        break;
      case "spring":
        this.tone(120, 0.05, "square", 0.04);
        break;
      case "boing":
        this.tone(220, 0.09, "square", 0.03, 0, 520);
        break;
      case "belt":
        this.tone(300, 0.03, "square", 0.03);
        this.tone(260, 0.03, "square", 0.03, 0.04);
        break;
      case "hurry":
        for (let i = 0; i < 3; i++) this.tone(hz(84), 0.05, "square", 0.05, i * 0.1);
        break;
      case "hammer":
      case "hammerdone":
      case "extra":
        this.jingle(e, 0.06);
        break;
      case "death":
        this.jingle("death");
        break;
      case "clear":
        this.jingle("clear");
        break;
      case "finale":
        this.jingle("finale", 0.09);
        break;
    }
  }
}
