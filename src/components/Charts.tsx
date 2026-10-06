import { Card } from "@/components/ui";

export interface Point { label: string; value: number; hint?: string; href?: string; id?: string }

const FOREST = "#2f6b3f";

function niceMax(v: number) {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

/** CSS column bar chart — responsive, no dependency. */
export function BarChart({ data, color = FOREST, unit = "", height = 160, onBarClick }: {
  data: Point[]; color?: string; unit?: string; height?: number; onBarClick?: (d: Point, i: number) => void;
}) {
  if (!data.length) return <Empty />;
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const everyNth = Math.ceil(data.length / 12); // avoid crowded x-axis
  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }}>
        {data.map((d, i) => {
          const bar = (
            <div
              className="w-full rounded-t transition-all"
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0, background: color }}
              title={`${d.label}: ${d.value}${unit}${d.hint ? ` · ${d.hint}` : ""}`}
            />
          );
          const cls = "group relative flex flex-1 flex-col items-center justify-end";
          if (onBarClick)
            return <button key={i} type="button" onClick={() => onBarClick(d, i)} className={`${cls} cursor-pointer transition hover:opacity-80`}>{bar}</button>;
          return d.href
            ? <a key={i} href={d.href} className={`${cls} cursor-pointer transition hover:opacity-80`}>{bar}</a>
            : <div key={i} className={cls}>{bar}</div>;
        })}
      </div>
      <div className="mt-1 flex gap-1">
        {data.map((d, i) => (
          <div key={i} className="flex-1 truncate text-center text-[9px] text-black/40">
            {i % everyNth === 0 ? d.label : ""}
          </div>
        ))}
      </div>
    </div>
  );
}

/** SVG line chart with area fill — responsive via viewBox. */
export function LineChart({ data, color = FOREST, unit = "", height = 160, valueFmt }: {
  data: Point[]; color?: string; unit?: string; height?: number; valueFmt?: (v: number) => string;
}) {
  if (data.length < 2) return <Empty />;
  const W = 100, H = 40;
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const x = (i: number) => (i / (data.length - 1)) * W;
  const y = (v: number) => H - (v / max) * H;
  const line = data.map((d, i) => `${x(i).toFixed(2)},${y(d.value).toFixed(2)}`).join(" ");
  const area = `0,${H} ${line} ${W},${H}`;
  const show = (v: number) => (valueFmt ? valueFmt(v) : `${v}${unit}`);
  const everyNth = Math.ceil(data.length / 8);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height }} className="overflow-visible">
        <polygon points={area} fill={color} opacity={0.1} />
        <polyline points={line} fill="none" stroke={color} strokeWidth={0.7} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {data.map((d, i) => {
          const dot = (
            <circle cx={x(i)} cy={y(d.value)} r={d.href ? 1.4 : 0.9} fill={color} vectorEffect="non-scaling-stroke"
              className={d.href ? "cursor-pointer" : undefined}>
              <title>{`${d.label}: ${show(d.value)}`}</title>
            </circle>
          );
          return d.href ? <a key={i} href={d.href}>{dot}</a> : <g key={i}>{dot}</g>;
        })}
      </svg>
      <div className="mt-1 flex">
        {data.map((d, i) => (
          <div key={i} className="flex-1 truncate text-center text-[9px] text-black/40">
            {i % everyNth === 0 ? d.label : ""}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Horizontal labelled bars — good for category distributions. */
export function HBarChart({ data, unit = "", valueFmt, onBarClick }: {
  data: (Point & { color?: string })[]; unit?: string; valueFmt?: (v: number) => string; onBarClick?: (d: Point, i: number) => void;
}) {
  if (!data.length) return <Empty />;
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const show = (v: number) => (valueFmt ? valueFmt(v) : `${v}${unit}`);
  return (
    <div className="space-y-2">
      {data.map((d, i) => {
        const row = (
          <>
            <div className="mb-0.5 flex justify-between text-xs">
              <span className="font-medium text-black/70">{d.label}</span>
              <span className="text-black/45">{show(d.value)}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/10">
              <div className="h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: d.color ?? FOREST }} />
            </div>
          </>
        );
        if (onBarClick)
          return <button key={i} type="button" onClick={() => onBarClick(d, i)} className="block w-full cursor-pointer rounded-md text-left transition hover:bg-black/[.03]">{row}</button>;
        return d.href
          ? <a key={i} href={d.href} className="block cursor-pointer rounded-md transition hover:bg-black/[.03]">{row}</a>
          : <div key={i}>{row}</div>;
      })}
    </div>
  );
}

const DONUT_PALETTE = ["#166534", "#2563eb", "#d97706", "#7c3aed", "#0d9488", "#dc2626", "#65a30d", "#db2777", "#0891b2", "#9333ea"];

/** Donut / share chart with a clickable legend. */
export function Donut({ data, valueFmt, unit = "", onBarClick }: {
  data: (Point & { color?: string })[]; valueFmt?: (v: number) => string; unit?: string; onBarClick?: (d: Point, i: number) => void;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!data.length || total <= 0) return <Empty />;
  const show = (v: number) => (valueFmt ? valueFmt(v) : `${v}${unit}`);
  const R = 15.915; // circumference ≈ 100 → dasharray values are percentages
  const C = 2 * Math.PI * R;
  let offset = 0;
  const colorOf = (d: Point & { color?: string }, i: number) => d.color ?? DONUT_PALETTE[i % DONUT_PALETTE.length];
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 42 42" className="h-32 w-32 shrink-0">
        <circle cx={21} cy={21} r={R} fill="none" stroke="#0000000f" strokeWidth={5} />
        {data.map((d, i) => {
          const len = (d.value / total) * C;
          const el = (
            <circle key={i} cx={21} cy={21} r={R} fill="none" stroke={colorOf(d, i)} strokeWidth={5}
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 21 21)"
              className={onBarClick ? "cursor-pointer" : undefined}
              onClick={onBarClick ? () => onBarClick(d, i) : undefined}>
              <title>{`${d.label}: ${show(d.value)}`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
        <text x={21} y={21.5} textAnchor="middle" dominantBaseline="middle" className="fill-current text-[4px] font-bold text-forest-dark">
          {data.length}
        </text>
      </svg>
      <div className="flex-1 space-y-1">
        {data.map((d, i) => {
          const row = (
            <>
              <span className="flex items-center gap-1.5 truncate">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorOf(d, i) }} />
                <span className="truncate text-black/70">{d.label}</span>
              </span>
              <span className="shrink-0 text-black/45">{show(d.value)} · {Math.round((d.value / total) * 100)}%</span>
            </>
          );
          return onBarClick
            ? <button key={i} type="button" onClick={() => onBarClick(d, i)} className="flex w-full items-center justify-between gap-2 rounded-md px-1 py-0.5 text-xs transition hover:bg-black/[.03]">{row}</button>
            : <div key={i} className="flex items-center justify-between gap-2 px-1 py-0.5 text-xs">{row}</div>;
        })}
      </div>
    </div>
  );
}

/** Card wrapper so charts sit consistently in a dashboard grid. */
export function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-3">
        <h2 className="font-bold text-forest-dark">{title}</h2>
        {subtitle && <p className="text-xs text-black/45">{subtitle}</p>}
      </div>
      {children}
    </Card>
  );
}

function Empty() {
  return <div className="grid h-32 place-items-center text-sm text-black/30">Not enough data yet.</div>;
}
