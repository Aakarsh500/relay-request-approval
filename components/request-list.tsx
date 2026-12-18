import { useState, useRef, useEffect } from "react";
import {
  Search,
  SlidersHorizontal,
  ArrowDownWideNarrow,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Ellipsis,
  Check,
  X,
  Inbox,
  Eye,
  Pencil,
  Send,
  CheckCircle2,
  XCircle,
  Ban,
} from "lucide-react";
import {
  type Item,
  type Action,
  latest,
  statuses,
  categories,
} from "@/lib/model";
import { Brief, Signal, matches, type Focus, type OnAdvice } from "./gemini";
import { type View } from "./navigation";
import { CategoryIcon, Badge, dateText, EventLine } from "./presentation";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "./ui/dropdown-menu";

export function actionsFor(item: Item, creator: boolean): Action[] {
  if (creator && item.status === "Draft") return ["submit", "cancel"];
  if (item.status === "Submitted")
    return creator ? ["cancel"] : ["approve", "reject"];
  return [];
}
export const verbs = {
  approve: "Approve",
  reject: "Reject",
  submit: "Submit",
  cancel: "Cancel request",
};
export const icons = {
  approve: CheckCircle2,
  reject: XCircle,
  submit: Send,
  cancel: Ban,
};
type Props = {
  enabled: boolean;
  onAdvice: OnAdvice;
  view: View;
  creator: boolean;
  items: Item[];
  open: (i: Item) => void;
  edit: (i: Item) => void;
  act: (i: Item, a: Action) => void;
};
export function RequestList({
  view,
  creator,
  items,
  open,
  edit,
  act,
  enabled,
  onAdvice,
}: Props) {
  const [focus, setFocus] = useState<Focus>();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("Latest first");
  const [page, setPage] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !document.querySelector(
          '[role="dialog"],[role="alertdialog"],[role="menu"]',
        ) &&
        document.activeElement !== input.current
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  const activity = view === "Activity";
  const filtered = items.filter(
    (i) =>
      (activity || view === "All" || i.status === view) &&
      (!status || status === i.status) &&
      (!category || category === i.category) &&
      [i.id, i.title, i.description, i.category].some((t) =>
        t.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );
  const scope = creator ? "Draft" : "Submitted";
  const actionable = filtered.filter((i) => i.status === scope);
  const results = focus
    ? actionable.filter((i) => matches(i, focus))
    : filtered;
  const direction = sort === "Latest first" ? -1 : 1;
  results.sort((a, b) =>
    sort === "Title A–Z"
      ? a.title.localeCompare(b.title)
      : direction * (latest(a).at - latest(b).at),
  );
  const events = activity
    ? results
        .flatMap((item) => item.history.map((event) => ({ event, item })))
        .sort((a, b) => direction * (a.event.at - b.event.at))
    : [];
  const total = activity ? events.length : results.length;
  const size = activity ? 10 : 7;
  const pages = Math.ceil(total / size);
  const current = Math.max(1, Math.min(page, pages));
  const start = (current - 1) * size;
  const count = Number(!!category) + Number(!!status);
  function clear() {
    setCategory("");
    setStatus("");
    setFocus(undefined);
    setSearch("");
    setPage(1);
  }
  function filter(
    options: readonly string[],
    selected: string,
    set: (v: string) => void,
  ) {
    return options.map((v) => (
      <DropdownMenuItem
        key={v}
        onSelect={(e) => {
          e.preventDefault();
          set(v === selected ? "" : v);
          setFocus(undefined);
          setPage(1);
        }}
      >
        {v}
        {selected === v && <Check className="ml-auto text-primary" />}
      </DropdownMenuItem>
    ));
  }
  return (
    <>
      {(view === "All" || view === scope) && (
        <Brief
          enabled={enabled}
          creator={creator}
          items={actionable}
          open={open}
          onAdvice={onAdvice}
          focus={focus}
          select={(value) => {
            setFocus(value);
            setPage(1);
          }}
        />
      )}
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-2.5 p-4 sm:px-5 sm:py-[18px]">
          <label className="relative mr-auto w-full sm:w-[min(42%,350px)]">
            <Search
              className="absolute top-2.5 left-3 text-muted-foreground"
              size={17}
            />
            <input
              type="search"
              aria-label="Search requests"
              className="field h-9.5 pr-9 pl-9.5 text-[13px]"
              value={search}
              ref={input}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search requests..."
            />
            {!search && (
              <kbd className="absolute top-2 right-2.5 hidden rounded border px-1.5 text-xs leading-5 text-muted-foreground sm:block">
                /
              </kbd>
            )}
          </label>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="toolbar">
                <SlidersHorizontal />
                Filters
                {count > 0 && (
                  <span className="rounded bg-primary px-1.5 text-white">
                    {count}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="max-h-[65vh] w-52 overflow-y-auto"
            >
              {(view === "All" || activity) && (
                <>
                  <DropdownMenuLabel>Status</DropdownMenuLabel>
                  {filter(
                    statuses.filter((s) => creator || s !== "Draft"),
                    status,
                    setStatus,
                  )}
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuLabel>Category</DropdownMenuLabel>
              {filter(categories, category, setCategory)}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  setStatus("");
                  setFocus(undefined);
                  setCategory("");
                  setPage(1);
                }}
              >
                Clear filters
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="toolbar ml-auto sm:ml-0">
                <ArrowDownWideNarrow />
                {sort}
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {(activity
                ? ["Latest first", "Oldest first"]
                : ["Latest first", "Oldest first", "Title A–Z"]
              ).map((s) => (
                <DropdownMenuItem
                  key={s}
                  onSelect={() => {
                    setSort(s);
                    setPage(1);
                  }}
                >
                  {s}
                  {sort === s && <Check className="ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {count > 0 && (
          <div className="flex gap-2 px-5 pb-3">
            {[status, category].map(
              (v) =>
                v && (
                  <Button
                    key={v}
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      if (v === status) setStatus("");
                      else setCategory("");
                      setFocus(undefined);
                      setPage(1);
                    }}
                  >
                    {v}
                    <X />
                  </Button>
                ),
            )}
          </div>
        )}
        {!total ? (
          <div className="grid justify-items-center gap-3 border-t py-14">
            <Inbox className="text-muted-foreground" />
            <h2 className="font-semibold">
              {search || focus || count
                ? "No matching requests"
                : "Nothing here yet"}
            </h2>
            {(!!search || !!focus || !!count) && (
              <Button variant="outline" onClick={clear}>
                Clear search and filters
              </Button>
            )}
          </div>
        ) : activity ? (
          <ol className="border-t p-6">
            {events.slice(start, start + size).map(({ event, item }) => (
              <EventLine
                key={item.id + event.kind + event.at}
                item={item}
                event={event}
                onOpen={() => open(item)}
              />
            ))}
          </ol>
        ) : (
          <table className="w-full table-fixed text-left text-[13px]">
            <thead className="border-y bg-muted/80 text-xs text-muted-foreground">
              <tr className="h-10 [&>th]:font-medium">
                <th className="pl-4 sm:pl-6">Request</th>
                <th className="hidden w-[19%] md:table-cell">Category</th>
                <th className="w-[108px] sm:w-[21%]">Status</th>
                <th className="hidden w-[18%] sm:table-cell">Last updated</th>
                <th className="w-10 sm:w-15">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {results.slice(start, start + size).map((i) => (
                <tr
                  className="h-[68px] cursor-pointer transition-colors hover:bg-muted/60"
                  key={i.id}
                  onClick={() => open(i)}
                >
                  <td className="pr-2 pl-4 sm:pl-6">
                    <button
                      className="flex w-full items-center gap-3 text-left"
                      aria-label={"View " + i.title}
                    >
                      <span className="hidden min-[460px]:block">
                        <CategoryIcon category={i.category} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold sm:text-sm sm:font-[550]">
                          {i.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {i.id}
                          <Signal item={i} />
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="hidden text-muted-foreground md:table-cell">
                    {i.category}
                  </td>
                  <td>
                    <Badge status={i.status} />
                  </td>
                  <td
                    className="hidden text-muted-foreground sm:table-cell"
                    title={dateText(latest(i).at, true)}
                  >
                    {dateText(latest(i).at)}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={"Actions for " + i.id}
                        >
                          <Ellipsis className="size-5 text-muted-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => open(i)}>
                          <Eye />
                          View details
                        </DropdownMenuItem>
                        {i.status === "Draft" && (
                          <DropdownMenuItem onSelect={() => edit(i)}>
                            <Pencil />
                            Edit draft
                          </DropdownMenuItem>
                        )}
                        {actionsFor(i, creator).map((a) => {
                          const Icon = icons[a];
                          return (
                            <DropdownMenuItem
                              key={a}
                              onSelect={() => act(i, a)}
                            >
                              <Icon />
                              {verbs[a]}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {total > 0 && (
          <div className="flex items-center justify-between border-t px-4 py-3.5 text-xs text-muted-foreground sm:px-6 sm:text-[13px]">
            <span>
              {start + 1}–{Math.min(total, start + size)} of {total}{" "}
              {activity
                ? total === 1
                  ? "event"
                  : "events"
                : total === 1
                  ? "request"
                  : "requests"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                aria-label="Previous page"
                size="icon-sm"
                variant="outline"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft />
              </Button>
              <span>
                {current} / {pages}
              </span>
              <Button
                aria-label="Next page"
                size="icon-sm"
                variant="outline"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
