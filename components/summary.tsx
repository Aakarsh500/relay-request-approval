import { type Item } from "@/lib/model";
import { statusMap } from "./presentation";
import { cn } from "@/lib/utils";
const cards = ["All", "Submitted", "Approved", "Rejected"] as const;
type Card = (typeof cards)[number];
function trend(items: Item[], card: Card, now: number) {
  // Recent activity sampled daily, with a two-day half-life.
  const day = 86400000;
  const times = items.map((i) =>
    card === "All"
      ? i.history[0].at
      : i.history.find((e) => e.status === card)?.at,
  );
  const values = Array.from({ length: 15 }, (_, i) => {
    const end = now - (14 - i) * day;
    return times.reduce<number>(
      (sum, t) =>
        t === undefined || t > end ? sum : sum + 2 ** ((t - end) / (2 * day)),
      0,
    );
  });
  const max = Math.max(1, ...values);
  const heights = values.map((v) => 32 - (27 * v) / max);
  return heights.reduce(
    (path, y, i) =>
      i === 0
        ? "M0 " + y
        : path +
          " C" +
          (i * 8 - 4) +
          " " +
          heights[i - 1] +
          " " +
          (i * 8 - 4) +
          " " +
          y +
          " " +
          i * 8 +
          " " +
          y,
    "",
  );
}
export function Summary({
  items,
  go,
  now,
}: {
  items: Item[];
  go: (v: Card) => void;
  now: number;
}) {
  return (
    <section
      aria-label="Request summary"
      className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 xl:gap-5"
    >
      {cards.map((s) => {
        const [Icon, style, color] = statusMap[s];
        const d = trend(items, s, now);
        const id = "fill-" + s;
        return (
          <button
            key={s}
            onClick={() => go(s)}
            className="panel min-w-0 p-3 text-left transition hover:border-ring/60 hover:shadow-sm sm:p-[18px] xl:p-5"
          >
            <span className="flex items-center gap-2.5 text-[12px] font-medium text-[#4d5a73] sm:text-[13px] xl:text-sm dark:text-slate-300">
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-[9px] sm:size-8",
                  style,
                )}
              >
                <Icon size={18} />
              </span>
              {s === "All" ? "Total requests" : s}
            </span>
            <span className="mt-3 flex items-end justify-between gap-2 text-[28px] leading-none font-semibold tracking-[-.045em] sm:text-[32px]">
              {items.filter((i) => s === "All" || i.status === s).length}
              <svg
                className="w-[52%] max-w-[114px] overflow-visible"
                viewBox="0 0 112 37"
                aria-hidden="true"
              >
                <title>
                  {s === "All" ? "Creation" : s} activity over 15 days, weighted
                  toward recent events
                </title>
                <defs>
                  <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity=".22" />
                    <stop offset="100%" stopColor={color} stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d={d + " L112 37 L0 37 Z"} fill={"url(#" + id + ")"} />
                <path
                  d={d}
                  stroke={color}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            </span>
          </button>
        );
      })}
    </section>
  );
}
