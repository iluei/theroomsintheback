/** Stops a creature or danger line from coming back while the player still remembers it. */
export class NoRepeat {
  private seen = new Map<string, number>();
  ok(line: string, now: number) {
    const gap = line.startsWith("Teeth") ? 20 : 120;
    if (now - (this.seen.get(line) ?? -1e9) < gap) return false;
    this.seen.set(line, now);
    return true;
  }
}
