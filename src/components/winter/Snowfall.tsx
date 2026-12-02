// Gentle falling snow for the dark sections (decorative, aria-hidden, CSS only).
// With prefers-reduced-motion the flakes stay still, scattered over the section.

/** Deterministic pseudo-random numbers, so server and browser render the same flakes. */
function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function Snowfall({ count = 34, seed = 1 }: { count?: number; seed?: number }) {
  return (
    <div className="snowfall" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const r = (k: number) => rand(seed * 1000 + i * 7 + k);
        const size = 3 + r(1) * 5;
        const style = {
          "--x": `${(r(2) * 100).toFixed(2)}%`,
          "--y": `${(r(3) * 100).toFixed(2)}%`,
          "--s": `${size.toFixed(1)}px`,
          "--o": (0.25 + r(4) * 0.4).toFixed(2),
          "--drift": `${((r(5) - 0.5) * 60).toFixed(0)}px`,
          "--d": `${(10 + r(6) * 12).toFixed(1)}s`,
          "--delay": `${(-r(7) * 22).toFixed(1)}s`,
        } as React.CSSProperties;
        return <span key={i} className="flake" style={style} />;
      })}
    </div>
  );
}
