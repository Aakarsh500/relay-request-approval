import {
  KeyRound,
  Monitor,
  Plane,
  PanelsTopLeft,
  ReceiptText,
  CalendarDays,
  Folder,
  Clock3,
  CircleCheck,
  CircleX,
  Ban,
  FilePenLine,
  Files,
  Loader2,
} from "lucide-react";
import {
  type Item,
  type Status,
  type Category,
  type Event,
  labels,
} from "@/lib/model";
import { cn } from "@/lib/utils";
const categoryMap = {
  Access: [
    KeyRound,
    "bg-violet-100 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300",
  ],
  Equipment: [
    Monitor,
    "bg-blue-100/80 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300",
  ],
  Software: [
    PanelsTopLeft,
    "bg-cyan-100/80 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300",
  ],
  Travel: [
    Plane,
    "bg-orange-100/80 text-orange-600 dark:bg-orange-400/15 dark:text-orange-300",
  ],
  Expenses: [
    ReceiptText,
    "bg-emerald-100/80 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  ],
  "Time off": [
    CalendarDays,
    "bg-pink-100/80 text-pink-600 dark:bg-pink-400/15 dark:text-pink-300",
  ],
  Other: [Folder, "bg-muted text-muted-foreground"],
} as const;
export const statusMap = {
  Draft: [
    FilePenLine,
    "text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-500/20",
    "#96a2b8",
  ],
  Submitted: [
    Clock3,
    "text-[#a46005] bg-[#fff4dc] dark:text-amber-300 dark:bg-amber-400/15",
    "#f5a818",
  ],
  Approved: [
    CircleCheck,
    "text-[#088258] bg-[#e1f8ef] dark:text-emerald-300 dark:bg-emerald-400/15",
    "#13b782",
  ],
  Rejected: [
    CircleX,
    "text-[#d43c4f] bg-[#ffebef] dark:text-rose-300 dark:bg-rose-400/15",
    "#f45c73",
  ],
  Cancelled: [
    Ban,
    "text-muted-foreground bg-muted dark:bg-slate-500/20",
    "#94a3b8",
  ],
  All: [
    Files,
    "text-[#395ff7] bg-[#eaf0ff] dark:bg-blue-500/20 dark:text-blue-300",
    "#456aff",
  ],
} as const;
export function CategoryIcon({ category }: { category: Category }) {
  const [Icon, style] = categoryMap[category];
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-[10px]",
        style,
      )}
    >
      <Icon size={18} />
    </span>
  );
}
export function Badge({ status }: { status: Status }) {
  const [Icon, style] = statusMap[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-4 font-medium",
        style,
      )}
    >
      <Icon size={13.5} strokeWidth={2} />
      {status}
    </span>
  );
}
export function Spin() {
  return <Loader2 className="animate-spin" aria-label="Loading" />;
}
export function dateText(at: number, full = false) {
  const date = new Date(at);
  const minutes = Math.floor((Date.now() - at) / 60000);
  if (!full && minutes < 60)
    return minutes < 1 ? "Just now" : minutes + " min ago";
  if (!full && minutes < 1440) return Math.floor(minutes / 60) + " hr ago";
  return date.toLocaleString(
    "en-US",
    full
      ? {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }
      : { month: "short", day: "numeric", year: "numeric" },
  );
}
export function EventLine({
  event,
  item,
  onOpen,
}: {
  event: Event;
  item?: Item;
  onOpen?: () => void;
}) {
  const [Icon, style] = statusMap[event.status];
  return (
    <li className="relative flex items-start gap-3 pb-6 last:pb-0 before:absolute before:top-8 before:bottom-0 before:left-4 before:border-l before:border-border last:before:hidden">
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full",
          style,
        )}
      >
        <Icon size={16} />
      </span>
      <div className="min-w-0 pt-1">
        <p className="font-medium">{labels[event.kind]}</p>
        {item && (
          <button
            onClick={onOpen}
            className="mt-1 text-left text-blue-600 hover:underline dark:text-blue-300 wrap-anywhere"
          >
            {item.id} · {item.title}
          </button>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          {event.by} · {dateText(event.at, true)}
        </p>
      </div>
    </li>
  );
}
