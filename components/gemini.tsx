import { useState } from "react";
import {
  Check,
  CircleDashed,
  Sparkles,
  Timer,
  WandSparkles,
  ArrowUpRight,
  X,
} from "lucide-react";
import { type Advice, type Item, type Category } from "@/lib/model";
import { api, message } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import { Spin } from "./presentation";

export type OnAdvice = (item: Item, advice: Advice) => void;
export type Focus =
  "Needs detail" | "Clear scope" | "Time-sensitive" | "Unchecked";
export function matches(item: Item, focus: Focus) {
  const a = item.advice;
  if (!a) return focus === "Unchecked";
  switch (focus) {
    case "Needs detail":
      return !a.clear || !a.reason;
    case "Clear scope":
      return a.clear && a.reason;
    case "Time-sensitive":
      return a.urgent;
    default:
      return false;
  }
}
export function Signal({ item }: { item: Item }) {
  if (!item.advice || !["Draft", "Submitted"].includes(item.status))
    return null;
  const label = item.advice.urgent
    ? "Time-sensitive"
    : matches(item, "Needs detail")
      ? "Needs detail"
      : "Clear scope";
  return (
    <span
      className="ml-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-300"
      title="Gemini Decision 2"
    >
      <Sparkles size={12} />
      {label}
    </span>
  );
}
const shell =
  "rounded-[14px] border border-indigo-200/80 bg-linear-to-r from-indigo-50 via-[#f5f7ff] to-[#edf5ff] dark:border-indigo-400/30 dark:from-indigo-500/15 dark:via-blue-500/10 dark:to-indigo-400/10";
const ink = "text-indigo-700 dark:text-indigo-300";
function Mark() {
  return (
    <span className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-white/90 shadow-xs dark:border-indigo-400/20 dark:bg-indigo-400/10">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id="prism" x1="0" y1="1" x2=".8" y2="0">
            <stop stopColor="#10bfc6" />
            <stop offset=".42" stopColor="#397bff" />
            <stop offset=".8" stopColor="#8858ef" />
            <stop offset="1" stopColor="#ef79bd" />
          </linearGradient>
        </defs>
        <path
          fill="url(#prism)"
          d="M16 0Q17.6 14.4 32 16Q17.6 17.6 16 32Q14.4 17.6 0 16Q14.4 14.4 16 0"
        />
      </svg>
    </span>
  );
}
const privacy =
  "Checks send titles and descriptions to Google. Use sample data on the free tier.";
export function CheckPanel({
  advice,
  enabled,
  checking,
  run,
  apply,
  category,
  disabled = false,
}: {
  advice?: Advice;
  enabled: boolean;
  checking: boolean;
  run: () => void;
  apply?: (c: Category) => void;
  category: Category;
  disabled?: boolean;
}) {
  const editor = !!apply;
  return (
    <section className={cn(shell, "p-4")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={cn(
            "flex items-center gap-1.5 text-[13px] font-semibold",
            ink,
          )}
        >
          <Sparkles size={16} />
          Gemini Decision 2
        </h3>
        {enabled && !advice && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={run}
            disabled={checking || disabled}
          >
            {checking ? (
              <>
                <Spin />
                Checking…
              </>
            ) : editor ? (
              "Check draft"
            ) : (
              "Check request"
            )}
          </Button>
        )}
      </div>
      {!advice ? (
        <div className="mt-2 text-xs leading-5 text-muted-foreground">
          <p>Check scope, purpose, urgency and category.</p>
          {enabled ? (
            <p>{privacy}</p>
          ) : (
            <details className="mt-1">
              <summary className="cursor-pointer font-medium">
                Enable checks
              </summary>
              Add a Google AI Studio key to <code>GEMINI_API_KEY</code> in{" "}
              <code>.env.local</code> and reload Relay.
            </details>
          )}
        </div>
      ) : (
        <div aria-live="polite" className="mt-3 space-y-2 text-[13px]">
          {[
            {
              ok: advice.clear,
              text: advice.clear
                ? "The requested action is clear."
                : editor
                  ? "Specify what you need, including scope or quantity."
                  : "Confirm exactly what is being requested.",
            },
            {
              ok: advice.reason,
              text: advice.reason
                ? "The purpose is clear."
                : editor
                  ? "Explain why you need it or who benefits."
                  : "The reason may need clarification.",
            },
          ].map(({ ok, text }) => (
            <p key={text} className="flex items-start gap-2">
              {ok ? (
                <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" />
              ) : (
                <CircleDashed
                  size={15}
                  className="mt-0.5 shrink-0 text-amber-600"
                />
              )}
              {text}
            </p>
          ))}
          {advice.urgent && (
            <p className="flex items-start gap-2">
              <Timer size={15} className="mt-0.5 shrink-0 text-indigo-600" />
              Time-sensitive · Check the deadline or blocker.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/70 pt-2">
            {advice.category
              ? "Suggested category · " + advice.category
              : "No clear category match"}
            {apply && advice.category && advice.category !== category && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => apply(advice.category!)}
              >
                Apply
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
export async function checkSaved(item: Item) {
  return api<Advice>("check", "POST", {
    id: item.id,
    version: item.history.length,
  });
}
export function Brief({
  items,
  creator,
  enabled,
  focus,
  select,
  onAdvice,
  open,
}: {
  items: Item[];
  creator: boolean;
  enabled: boolean;
  focus?: Focus;
  select: (v?: Focus) => void;
  onAdvice: OnAdvice;
  open: (item: Item) => void;
}) {
  const [dialog, setDialog] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [queue, setQueue] = useState<Item[]>([]);
  const target = creator ? "draft" : "request";
  const unchecked = items.filter((i) => !i.advice);
  const group = unchecked.slice(0, 5);
  const sections: Focus[] = [
    "Needs detail",
    "Time-sensitive",
    "Clear scope",
    "Unchecked",
  ];
  const checked = items.length - unchecked.length;
  const count = (f: Focus) => items.filter((i) => matches(i, f)).length;
  const candidates = items.filter(
    (item) => item.advice && (!focus || matches(item, focus)),
  );
  const priority = creator ? "Needs detail" : "Time-sensitive";
  // The session list is newest-first. Within each group, surface the oldest request.
  const next =
    candidates.findLast((i) => matches(i, priority)) ?? candidates.at(-1);
  const busy = progress > 0;
  function dismiss() {
    setError("");
    setDialog(false);
  }
  async function run() {
    setError("");
    try {
      for (const [index, item] of queue.entries()) {
        setProgress(index + 1);
        const result = await checkSaved(item);
        onAdvice(item, result);
      }
      if (focus === "Unchecked") select(undefined);
      dismiss();
    } catch (e) {
      setError(message(e));
    } finally {
      setProgress(0);
    }
  }
  if (!items.length && !focus && !dialog) return null;
  const button = enabled
    ? "Check " + group.length + " " + target + (group.length === 1 ? "" : "s")
    : "Set up Gemini";
  return (
    <section
      aria-label="Gemini Decision 2"
      className={cn(
        shell,
        "relative flex flex-wrap items-center gap-3 overflow-hidden px-4 py-4 sm:gap-4 sm:px-5",
      )}
    >
      <svg
        className="pointer-events-none absolute right-0 bottom-0 hidden h-full w-[32%] opacity-[.13] md:block"
        viewBox="0 0 340 90"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 13 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${110 + i * 3} C 110 ${95 - i * 12}, 160 ${-65 + i * 16}, 350 ${34 + i * 6}`}
            fill="none"
            stroke="#6574f5"
            strokeWidth=".9"
          />
        ))}
      </svg>
      <Mark />
      <div className="relative min-w-[165px] flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 className="font-semibold">
            {creator ? "Draft readiness" : "Review priorities"}
          </h2>
          <span className={cn("text-xs font-medium", ink)}>
            Gemini Decision 2
          </span>
        </div>
        {!checked && !focus ? (
          <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
            {creator
              ? "Spot missing details and time-sensitive needs before you submit."
              : "Find time-sensitive requests and flag missing context before you decide."}
          </p>
        ) : (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sections.map((f) => {
              const n = count(f);
              if (!n && f !== focus) return null;
              return (
                <button
                  key={f}
                  aria-pressed={focus === f}
                  onClick={() => select(focus === f ? undefined : f)}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200/70 bg-background/70 px-2 py-1 text-xs font-medium text-muted-foreground hover:border-indigo-400 aria-pressed:border-indigo-400 aria-pressed:text-indigo-700 dark:border-indigo-400/30 dark:aria-pressed:text-indigo-300"
                >
                  <strong className="text-foreground">{n}</strong>
                  {f}
                  {focus === f && <X size={12} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {next && (!group.length || focus) && (
        <Button
          variant="outline"
          title={next.title}
          className={cn(
            "relative border-indigo-200 bg-background text-[13px] shadow-xs max-sm:ml-[52px]",
            ink,
          )}
          onClick={() => open(next)}
        >
          {creator ? "Open draft" : "Review next"}
          <ArrowUpRight />
        </Button>
      )}
      {group.length > 0 && (
        <Button
          onClick={() => {
            setQueue(group);
            setDialog(true);
          }}
          variant="outline"
          className={cn(
            "relative border-indigo-200 bg-background text-[13px] shadow-xs max-sm:ml-[52px] dark:border-indigo-400/25",
            ink,
          )}
        >
          <WandSparkles />
          {button}
        </Button>
      )}
      <Dialog
        open={dialog}
        onOpenChange={() => {
          if (!busy) dismiss();
        }}
      >
        <DialogContent
          showCloseButton={!busy}
          className="max-h-[90dvh] overflow-auto"
        >
          <DialogTitle>
            {enabled
              ? "Check with Gemini Decision 2?"
              : "Set up Gemini Decision 2"}
          </DialogTitle>
          <DialogDescription>
            {enabled
              ? privacy + " This won’t change any request status."
              : "Use a Google AI Studio key to check drafts and prioritize the review queue."}
          </DialogDescription>
          {enabled ? (
            <>
              <ul className="divide-y">
                {queue.map((item) => (
                  <li key={item.id} className="flex items-center gap-2 py-2">
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {item.id}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </li>
                ))}
              </ul>
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" disabled={busy} onClick={dismiss}>
                  {error ? "Close" : "Go back"}
                </Button>
                {!error && (
                  <Button disabled={busy} onClick={run}>
                    {busy ? (
                      <>
                        <Spin />
                        Checking {progress} of {queue.length}
                      </>
                    ) : (
                      "Run checks"
                    )}
                  </Button>
                )}
              </DialogFooter>
            </>
          ) : (
            <>
              <ol className="list-decimal space-y-3 pl-5 leading-6">
                <li>
                  Get a key from{" "}
                  <a
                    className={cn(
                      "inline-flex items-center gap-1 underline",
                      ink,
                    )}
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Google AI Studio
                    <ArrowUpRight size={14} />
                  </a>
                  .
                </li>
                <li>
                  Set <code>GEMINI_API_KEY</code> in the project’s{" "}
                  <code>.env.local</code> file. Keep the key private.
                </li>
                <li>
                  Save the file and refresh Relay. Restart the server if needed.
                </li>
              </ol>
              <p className="text-sm text-muted-foreground">{privacy}</p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
