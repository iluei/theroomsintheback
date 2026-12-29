/** The one loading screen for every level. */
export function LoadingScreen({ pct }: { pct: number }) {
  return (
    <div className="loading absolute inset-0 z-20 flex items-center justify-center bg-black text-sm tracking-[0.3em] text-neutral-500">
      {pct >= 0.99 ? <span className="animate-pulse">PREPARING VISUALS, ONE MOMENT…</span> : `LOADING ${Math.round(Math.max(0, pct) * 100)}%`}
    </div>
  );
}
