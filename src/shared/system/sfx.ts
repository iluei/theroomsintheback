// Keeps one-shot sounds from swamping the audio thread. When it cannot render in time, everything goes silent until it catches up.
// Priority: "always" (the player and entities) is never refused. "near" sounds rank by distance, closest first.
// "ambient" (whispers, drips, other atmosphere) ranks below all of them.
export type Rank = "always" | "near" | "ambient";
const MAX = 24, CEILING = 48;

interface Shot { score: number; end: number; nodes: AudioNode[]; timer: number }
export interface Handle { own(...n: AudioNode[]): void; until(time: number): void }

export class SfxPool {
  private live: Shot[] = [];
  private ear = [0, 0];
  constructor(private ctx: AudioContext) {}
  listen(x: number, z: number) { this.ear = [x, z]; }
  /** May this sound play? Returns null if not, and then it must not be connected to anything. */
  admit(pos: readonly number[] | null | undefined, secs: number, rank: Rank): Handle | null {
    if (this.ctx.state !== "running") return null;
    const d = pos ? Math.hypot(pos[0] - this.ear[0], pos[2] - this.ear[1]) : 0;
    const score = rank === "always" ? Infinity : (rank === "near" ? 0 : -1e6) - d;
    if (this.live.length >= MAX) {
      const low = this.live.reduce((a, b) => (b.score < a.score ? b : a));
      if (low.score < score || (score === Infinity && this.live.length >= CEILING)) this.drop(low);
      else if (score !== Infinity) return null;
    }
    const shot: Shot = { score, end: this.ctx.currentTime + secs, nodes: [], timer: 0 };
    this.live.push(shot);
    const arm = () => {
      clearTimeout(shot.timer);
      shot.timer = window.setTimeout(() => this.drop(shot), Math.max(0, shot.end - this.ctx.currentTime) * 1000);
    };
    arm();
    return {
      own: (...n) => { shot.nodes.push(...n); },
      until: (time) => { if (time > shot.end) { shot.end = time; arm(); } },
    };
  }
  private drop(shot: Shot) {
    const i = this.live.indexOf(shot);
    if (i < 0) return;
    this.live.splice(i, 1);
    clearTimeout(shot.timer);
    for (const n of shot.nodes) if (n instanceof GainNode) n.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    setTimeout(() => { for (const n of shot.nodes) n.disconnect(); }, 50);
  }
}

export function limiter(ctx: AudioContext): DynamicsCompressorNode {
  const c = ctx.createDynamicsCompressor();
  c.threshold.value = -4; c.knee.value = 0; c.ratio.value = 20; c.attack.value = 0.002; c.release.value = 0.15;
  c.connect(ctx.destination);
  return c;
}
