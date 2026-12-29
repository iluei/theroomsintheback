import { Component, type ReactNode } from "react";

const screen = "flex h-screen w-screen flex-col items-center justify-center gap-4 bg-black px-8 text-center font-[family-name:var(--f-game)] text-sm leading-6 text-neutral-400";

export const isMobile = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export class CrashScreen extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(e: unknown) { return { error: String(e instanceof Error ? e.message : e) }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={screen}>
        <p className="tracking-[0.3em] text-neutral-200">SOMETHING BROKE</p>
        <p className="max-w-md">Reload the page. If it keeps happening, send us a screenshot of this. Your browser may have graphics acceleration turned off.</p>
        <p className="max-w-md break-words text-xs text-neutral-600">{this.state.error}</p>
        <button className="border border-neutral-600 px-6 py-2 text-neutral-200" onClick={() => location.reload()}>RELOAD</button>
      </div>
    );
  }
}
