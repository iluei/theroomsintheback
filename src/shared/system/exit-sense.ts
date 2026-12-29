/** "The exit is near" lines, shared by every level. Speaks when you cross into a closer ring, never gives a direction. */
export interface Ring { d: number; lines: string[] }

const QUIET = 25;
const GAP = 90;
const GAP_CLOSEST = 45;

export class ExitSense {
  private level = 0; private at = -1e9; private talked = -1e9;
  constructor(private rings: Ring[]) {}
  check(dist: number, now: number, busy: boolean): string | null {
    if (busy) this.talked = now;
    if (dist > this.rings[0].d * 1.8) { this.level = 0; return null; }
    let ring = 0;
    for (const r of this.rings) if (dist <= r.d) ring++;
    const gap = ring === this.rings.length ? GAP_CLOSEST : GAP;
    if (ring <= this.level || now - this.talked < QUIET || now - this.at < gap) return null;
    this.level = ring; this.at = now;
    const lines = this.rings[ring - 1].lines;
    return lines[Math.floor(Math.random() * lines.length)];
  }
  reset() { this.level = 0; }
}
