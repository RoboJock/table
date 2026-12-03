const CHAIRS = [0, 58, 122, 180, 238, 302];

export function TableMark({ size = "hero" }: { size?: "hero" | "mark" }) {
  const labeled = size === "hero";
  return (
    <svg
      className={`table-mark ${size}`}
      viewBox="0 0 280 200"
      role={labeled ? "img" : "presentation"}
      aria-label={labeled ? "A round table with empty chairs" : undefined}
      aria-hidden={labeled ? undefined : true}
    >
      <ellipse className="table-shadow" cx="140" cy="118" rx="108" ry="58" />
      {CHAIRS.map((deg) => {
        const rad = ((deg - 90) * Math.PI) / 180;
        const x = 140 + Math.cos(rad) * 102;
        const y = 104 + Math.sin(rad) * 64;
        return (
          <g key={deg} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg})`}>
            <rect className="chair" x="-16" y="-9" width="32" height="18" rx="7" />
          </g>
        );
      })}
      <ellipse className="table-side" cx="140" cy="112" rx="78" ry="44" />
      <ellipse className="table-top" cx="140" cy="100" rx="78" ry="44" />
      <ellipse className="table-inlay" cx="140" cy="98" rx="52" ry="26" />
    </svg>
  );
}
