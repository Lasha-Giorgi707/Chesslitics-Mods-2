// Right-click annotations, chess.com style. Coordinates are in squares (viewBox 0..8), already oriented.
export interface Arrow {
  from: [number, number]; // [col, row] in display space
  to: [number, number];
}

/** Player right-click arrows (amber). */
export const ARROW_AMBER = 'rgb(240,150,30)';
const W = 0.16; // shaft width in squares (thin)
const HEAD_L = 0.42;
const HEAD_W = 0.42;

function arrowPath(a: Arrow): string {
  const [c1, r1] = a.from;
  const [c2, r2] = a.to;
  const dc = c2 - c1;
  const dr = r2 - r1;
  const pts: [number, number][] = [[c1 + 0.5, r1 + 0.5]];
  // Knight jump → L-shape: go along the longer leg first, then turn. No square marked at the corner.
  if ((Math.abs(dc) === 1 && Math.abs(dr) === 2) || (Math.abs(dc) === 2 && Math.abs(dr) === 1)) {
    if (Math.abs(dr) > Math.abs(dc)) pts.push([c1 + 0.5, r2 + 0.5]);
    else pts.push([c2 + 0.5, r1 + 0.5]);
  }
  pts.push([c2 + 0.5, r2 + 0.5]);
  return polylineArrow(pts);
}

/** Builds an outline polygon for a polyline shaft with an arrowhead on the last segment. */
function polylineArrow(pts: [number, number][]): string {
  const n = pts.length;
  const [ex, ey] = pts[n - 1];
  const [px, py] = pts[n - 2];
  const len = Math.hypot(ex - px, ey - py);
  const ux = (ex - px) / len;
  const uy = (ey - py) / len;
  const base: [number, number] = [ex - ux * HEAD_L, ey - uy * HEAD_L];
  // Start a little away from the centre of the origin square, like chess.com.
  const [sx, sy] = pts[0];
  const [nx, ny] = pts[1];
  const sl = Math.hypot(nx - sx, ny - sy);
  const start: [number, number] = [sx + ((nx - sx) / sl) * 0.22, sy + ((ny - sy) / sl) * 0.22];
  const shaft = [start, ...pts.slice(1, -1), base];
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < shaft.length; i++) {
    const a = shaft[Math.max(0, i - 1)];
    const b = shaft[Math.min(shaft.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    let ox = (-dy / l) * (W / 2);
    let oy = (dx / l) * (W / 2);
    if (i > 0 && i < shaft.length - 1) {
      // corner: offset along both legs' normals (right angle → miter = sum of normals)
      const p = shaft[i - 1];
      const q = shaft[i + 1];
      const d1 = [shaft[i][0] - p[0], shaft[i][1] - p[1]];
      const d2 = [q[0] - shaft[i][0], q[1] - shaft[i][1]];
      const l1 = Math.hypot(d1[0], d1[1]);
      const l2 = Math.hypot(d2[0], d2[1]);
      ox = ((-d1[1] / l1) + (-d2[1] / l2)) * (W / 2);
      oy = ((d1[0] / l1) + (d2[0] / l2)) * (W / 2);
    }
    left.push([shaft[i][0] + ox, shaft[i][1] + oy]);
    right.push([shaft[i][0] - ox, shaft[i][1] - oy]);
  }
  const hx = -uy * (HEAD_W / 2);
  const hy = ux * (HEAD_W / 2);
  const outline = [
    ...left,
    [base[0] + hx, base[1] + hy],
    [ex, ey],
    [base[0] - hx, base[1] - hy],
    ...right.reverse(),
  ];
  return outline.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
}

export function Arrows({ arrows, color = ARROW_AMBER }: { arrows: Arrow[]; color?: string }) {
  if (!arrows.length) return null;
  return (
    <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
      <g opacity={0.85} fill={color}>
        {arrows.map((a, i) => (
          <polygon key={i} points={arrowPath(a)} />
        ))}
      </g>
    </svg>
  );
}
