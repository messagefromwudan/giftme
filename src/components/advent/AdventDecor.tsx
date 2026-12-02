// Decoration for the advent section, drawn like our Instagram advent posts: a string-light
// garland across the top, a few snowflakes and snow dots, dark-red pines with white stars and a
// soft snow drift at the bottom. Purely decorative (aria-hidden), no images to download.

/** A garland of swoops between hooks; bulbs hang along each swoop (quadratic Bézier).
 *  Shared with the winter theme (hero, offers). */
export function Garland({
  className = "adv-garland",
  string = "#7d0a16",
  bulbs: colors = ["#ffffff", "#ffd3d8", "#7d0a16"],
}: {
  className?: string;
  string?: string;
  bulbs?: string[];
}) {
  const width = 1440;
  const swoop = 240;
  const hookY = 4;
  const sagY = 62;
  const path: string[] = [`M0 ${hookY}`];
  const bulbs: { x: number; y: number; color: string; tilt: number }[] = [];
  for (let x0 = 0, i = 0; x0 < width; x0 += swoop) {
    const x1 = x0 + swoop;
    const cx = x0 + swoop / 2;
    path.push(`Q${cx} ${sagY} ${x1} ${hookY}`);
    for (const t of [0.17, 0.39, 0.61, 0.83]) {
      const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
      const y = (1 - t) ** 2 * hookY + 2 * (1 - t) * t * sagY + t ** 2 * hookY;
      bulbs.push({ x, y, color: colors[i++ % colors.length], tilt: (t - 0.5) * -30 });
    }
  }
  return (
    <svg className={className} viewBox={`0 0 ${width} 80`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <path d={path.join(" ")} fill="none" stroke={string} strokeWidth="2.5" />
      {bulbs.map((b, i) => (
        <g key={i} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.tilt.toFixed(1)})`}>
          <rect x="-3.5" y="-1" width="7" height="7" rx="1.5" fill="#2a0306" />
          <ellipse cx="0" cy="13" rx="6.5" ry="9" fill={b.color} />
          <ellipse cx="-2" cy="10" rx="1.6" ry="3" fill="#fff" opacity={b.color === "#ffffff" || b.color === "#ffd3d8" ? 0.7 : 0.3} />
        </g>
      ))}
    </svg>
  );
}

export function Snowflake({ className }: { className: string }) {
  return (
    <svg className={`adv-flake ${className}`} viewBox="-12 -12 24 24">
      <g stroke="#fff" strokeWidth="1.3" strokeLinecap="round" fill="none">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M0 0V-10.5" />
            <path d="M0 -6.5L-3 -9.2M0 -6.5L3 -9.2" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** A pine of three stacked tiers with a white star on top, like the posts. */
export function Pine({ className, color }: { className: string; color: string }) {
  return (
    <svg className={`adv-pine ${className}`} viewBox="0 0 100 160">
      <path d="M50 22L80 74H64L90 116H70L98 160H2L30 116H10L36 74H20Z" fill={color} />
      <path d="M50 2l3.4 7.2 7.8.9-5.8 5.4 1.6 7.7L50 19.3l-7 3.9 1.6-7.7-5.8-5.4 7.8-.9Z" fill="#fff" />
    </svg>
  );
}

export function AdventDecor() {
  return (
    <div className="adv-decor" aria-hidden="true">
      <Garland />
      <Snowflake className="left-[5%] top-[13%] w-11 opacity-35" />
      <Snowflake className="right-[7%] top-[9%] w-9 opacity-30" />
      <Snowflake className="right-[16%] top-[24%] w-6 opacity-25" />
      <Snowflake className="left-[13%] top-[31%] w-7 opacity-25 max-md:hidden" />
      <Snowflake className="left-[2%] top-[58%] w-8 opacity-20" />
      <Snowflake className="right-[3%] top-[66%] w-10 opacity-20 max-md:hidden" />
      {[
        "left-[22%] top-[11%]",
        "right-[27%] top-[15%]",
        "left-[8%] top-[44%]",
        "right-[9%] top-[40%]",
        "left-[46%] top-[93%]",
        "right-[38%] top-[86%]",
        "left-[30%] top-[80%]",
      ].map((pos) => (
        <span key={pos} className={`adv-dot ${pos}`} />
      ))}
      <Pine className="adv-pine--a" color="#a50f1d" />
      <Pine className="adv-pine--b" color="#b8131f" />
      <Pine className="adv-pine--c" color="#a50f1d" />
      <Pine className="adv-pine--d" color="#b8131f" />
      <svg className="adv-drift" viewBox="0 0 1440 90" preserveAspectRatio="none">
        <path d="M0 40C180 12 320 18 470 34S780 62 960 40 1260 10 1440 30V90H0Z" fill="#ffd9de" opacity="0.7" />
        <path d="M0 58C200 36 380 44 560 58S900 76 1080 58 1320 40 1440 52V90H0Z" fill="#fbf6f1" />
      </svg>
    </div>
  );
}
