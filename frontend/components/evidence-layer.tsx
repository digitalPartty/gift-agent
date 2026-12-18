export interface EvidenceGeometry {
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
}

export function EvidenceLayer({ geometry }: { geometry: EvidenceGeometry | null }) {
  if (!geometry) return null;

  return (
    <svg
      className="pointer-events-none absolute top-0 left-0 z-20"
      width={geometry.width}
      height={geometry.height}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      aria-hidden="true"
    >
      <path d={geometry.d} pathLength={1} className="evidence-path" />
      <circle cx={geometry.x1} cy={geometry.y1} r={2.5} className="evidence-dot" />
      <circle cx={geometry.x2} cy={geometry.y2} r={3} className="evidence-dot" />
    </svg>
  );
}
