import { useState } from "react";
import { useTheme } from "next-themes";
import {
  Layers,
  FilePenLine,
  History,
  HelpCircle,
  ChevronsUpDown,
  PanelLeft,
  ChevronRight,
  UserRound,
  ShieldCheck,
  Moon,
  Sun,
  Bell,
  Menu,
  Check,
  ArrowRightLeft,
} from "lucide-react";
import { type Item, people, type User, latest, labels } from "@/lib/model";
import { cn } from "@/lib/utils";
import { statusMap, dateText } from "./presentation";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "./ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "./ui/dropdown-menu";
export const filters = [
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;
export type View = "All" | "Draft" | "Activity" | (typeof filters)[number];
type Props = {
  items: Item[];
  user: User;
  view: View;
  go: (view: View) => void;
  switchUser: (id: string) => void;
  open: (item: Item) => void;
  collapsed: boolean;
  toggle: () => void;
};
export function viewTitle(view: View, creator: boolean) {
  return view === "All"
    ? creator
      ? "My requests"
      : "Review queue"
    : view === "Draft"
      ? "Drafts"
      : view === "Activity"
        ? "Activity log"
        : view + " requests";
}
export function Navigation({
  items,
  user,
  view,
  go,
  switchUser,
  open,
  collapsed,
  toggle,
}: Props) {
  const [mobile, setMobile] = useState(false);
  const [help, setHelp] = useState(false);
  const [read, setRead] = useState(0);
  const { resolvedTheme, setTheme } = useTheme();
  const creator = user.role === "Creator";
  const title = viewTitle(view, creator);
  function visit(v: View) {
    setMobile(false);
    go(v);
  }
  function nav(v: View, icon: React.ReactNode, text: string, count = false) {
    const n = items.filter((i) => i.status === v).length;
    return (
      <button
        key={v}
        onClick={() => visit(v)}
        aria-current={v === view ? "page" : undefined}
        className={cn("navlink", v === view && "active")}
      >
        {icon}
        {text}
        {count && (
          <span
            className={cn(
              "ml-auto text-xs tabular-nums",
              v === "Draft"
                ? "rounded-md bg-white/10 px-2 py-0.5"
                : v !== view && "text-[#9eacca]",
            )}
          >
            {n}
          </span>
        )}
      </button>
    );
  }
  const aside = (
    <div className="flex h-full flex-col overflow-y-auto bg-(--sidebar) text-white">
      <button
        onClick={() => visit("All")}
        className="flex items-center gap-2.5 px-7 pt-7 pb-10 text-[25px] leading-8 font-bold tracking-[-.045em]"
      >
        <svg width="33" height="33" viewBox="0 0 36 36" fill="none" aria-hidden>
          <path d="M1 17 12 2h23L24 17z" fill="#638bff" />
          <path d="M1 33 10 20h23L24 33z" fill="#3862ff" />
          <path d="M1 17 12 2l5 15z" fill="#94b7ff" />
          <path d="m1 33 9-13 5 13z" fill="#6487ff" />
        </svg>
        Relay
      </button>
      <nav className="px-4">
        <p className="navheading">Workspace</p>
        <div className="space-y-1">
          {nav("All", <Layers size={18} />, viewTitle("All", creator))}
          {creator && nav("Draft", <FilePenLine size={18} />, "Drafts", true)}
          {nav("Activity", <History size={18} />, "Activity log")}
        </div>
        <div className="mx-3 my-6 border-t border-white/10" />
        <p className="navheading">By status</p>
        {filters.map((s) =>
          nav(
            s,
            <span className="grid size-[18px] place-items-center">
              <span
                className="size-2 rounded-full"
                style={{ background: statusMap[s][2] }}
              />
            </span>,
            s,
            true,
          ),
        )}
      </nav>
      <div className="mt-auto p-4 pt-10">
        <button
          className="navlink"
          onClick={() => {
            setMobile(false);
            setHelp(true);
          }}
        >
          <HelpCircle size={18} />
          Help & shortcuts
        </button>
        <div className="mt-3 border-t border-white/10 pt-4" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              aria-label="Switch demo account"
              className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white/5"
            >
              <span className="grid size-9 place-items-center rounded-full bg-[#cbd8ff] text-[13px] font-semibold text-[#263e8d]">
                {creator ? "AM" : "MP"}
              </span>
              <span>
                <span className="block text-[13px] font-semibold">
                  {user.name}
                </span>
                <span className="text-xs text-[#abb9d5]">{user.role}</span>
              </span>
              <ChevronsUpDown size={16} className="ml-auto text-[#abb9d5]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel>Demo accounts</DropdownMenuLabel>
            {people.map((p) => (
              <DropdownMenuItem
                key={p.id}
                onSelect={() => {
                  setMobile(false);
                  switchUser(p.id);
                }}
              >
                {p.name} · {p.role}
                {p.id === user.id && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
  return (
    <>
      {!collapsed && (
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-[232px] lg:block xl:w-[248px]">
          {aside}
        </aside>
      )}
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent
          side="left"
          className="w-[260px] gap-0 border-none p-0 text-white"
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Browse requests
          </SheetDescription>
          {aside}
        </SheetContent>
      </Sheet>
      <header className="flex h-[68px] items-center gap-3 border-b bg-background px-4 sm:px-7 xl:px-10">
        <Button
          aria-label="Toggle sidebar"
          className="-ml-2 hidden text-muted-foreground lg:inline-flex"
          variant="ghost"
          size="icon-sm"
          onClick={toggle}
        >
          <PanelLeft className="size-[18px]" />
        </Button>
        <Button
          aria-label="Open menu"
          className="-ml-2 lg:hidden"
          variant="ghost"
          size="icon"
          onClick={() => setMobile(true)}
        >
          <Menu className="size-5" />
        </Button>
        <div className="hidden items-center gap-3 text-[13px] font-medium md:flex">
          <span className="mr-1 h-5 border-l" />
          <button
            onClick={() => visit("All")}
            className="text-muted-foreground hover:text-foreground"
          >
            Workspace
          </button>
          <ChevronRight className="text-muted-foreground" size={14} />
          {title}
        </div>
        <div
          className="ml-auto flex items-center gap-1 rounded-[10px] border bg-muted p-[3px]"
          role="group"
          aria-label="Demo role"
        >
          {people.map((p) => {
            const Icon = p.role === "Creator" ? UserRound : ShieldCheck;
            return (
              <button
                key={p.id}
                onClick={() => switchUser(p.id)}
                aria-pressed={user.id === p.id}
                className="flex h-7.5 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-blue-600 aria-pressed:shadow-sm sm:px-3 sm:text-[13px] dark:aria-pressed:text-blue-300"
              >
                <Icon size={15} />
                {p.role}
              </button>
            );
          })}
        </div>
        <div className="flex items-center text-muted-foreground sm:ml-2 sm:gap-2 sm:border-l sm:pl-4">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle theme"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            <Moon className="size-[19px] dark:hidden" />
            <Sun className="hidden size-[19px] dark:block" />
          </Button>
          <DropdownMenu
            onOpenChange={(v) => {
              if (v) setRead(Date.now());
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                aria-label="Notifications"
              >
                <Bell className="size-[19px]" />
                {items.some((i) => latest(i).at > read) && (
                  <span className="absolute top-1 right-2 size-2 rounded-full bg-primary ring-2 ring-background" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-[min(320px,92vw)] p-2"
            >
              <DropdownMenuLabel>Recent updates</DropdownMenuLabel>
              {items.slice(0, 5).map((i) => (
                <DropdownMenuItem
                  key={i.id}
                  className="block"
                  onSelect={() => open(i)}
                >
                  <p className="truncate font-medium">{i.title}</p>
                  <span className="text-xs text-muted-foreground">
                    {labels[latest(i).kind]} · {dateText(latest(i).at)}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent>
          <DialogTitle>Using Relay</DialogTitle>
          <DialogDescription>
            This local demo has two accounts. Switch between them in the top bar
            or profile menu.
          </DialogDescription>
          <div className="space-y-4 leading-6">
            <p>
              <strong>Creator</strong> · Save drafts, check them with Gemini,
              submit for review or cancel before a decision.
            </p>
            <p>
              <strong>Reviewer</strong> · Open a submitted request to approve or
              reject it. Decisions are final.
            </p>
            <p className="flex items-center gap-2">
              <ArrowRightLeft size={16} />
              Press <kbd>/</kbd> to search or <kbd>Esc</kbd> to close a dialog.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
