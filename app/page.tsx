"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  type User,
  type Item,
  type Draft,
  type Advice,
  type Action,
  labels,
} from "@/lib/model";
import { api, message } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Navigation, viewTitle, type View } from "@/components/navigation";
import { Summary } from "@/components/summary";
import { RequestList } from "@/components/request-list";
import { Editor, Details, Confirm } from "@/components/request-dialogs";

type Session = { user: User; items: Item[]; gemini: boolean; demo: boolean };
type Pending = { item?: Item; action: Action; draft?: Draft };
type Modal = { type: "details"; item: Item } | { type: "edit"; item?: Item };

export default function Page() {
  const [session, setSession] = useState<Session>();
  const [view, setView] = useState<View>("All");
  const [collapsed, setCollapsed] = useState(false);
  const [modal, setModal] = useState<Modal>();
  const [pending, setPending] = useState<Pending>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const [reset, setReset] = useState(0);
  const loading = useRef(false);
  const load = useCallback(async (id?: string) => {
    if (loading.current) return;
    loading.current = true;
    try {
      setError("");
      const data = await api<Session>("session", "POST", id ? { id } : {});
      setSession(data);
      setNow(Date.now());
      if (id) {
        setModal(undefined);
        setPending(undefined);
        setView("All");
        setReset((n) => n + 1);
        toast.success("Viewing as " + data.user.name, {
          id: "role",
          duration: 1500,
        });
      }
    } catch (e) {
      setError(message(e));
    } finally {
      loading.current = false;
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    const refresh = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", refresh);
    const interval = setInterval(refresh, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);
  function go(v: View) {
    setView(v);
    setReset((n) => n + 1);
    window.scrollTo(0, 0);
  }
  function onAdvice(item: Item, advice: Advice) {
    const update = (i: Item) =>
      i.id === item.id && i.history.length === item.history.length
        ? { ...i, advice }
        : i;
    setSession(
      (previous) =>
        previous && { ...previous, items: previous.items.map(update) },
    );
    setModal((previous) =>
      previous?.type === "details"
        ? { ...previous, item: update(previous.item) }
        : previous,
    );
  }
  function open(item: Item) {
    setModal({ type: "details", item });
  }
  function edit(item?: Item) {
    setModal({ type: "edit", item });
  }
  function close() {
    setModal(undefined);
  }
  async function mutate(item?: Item, draft?: Draft, action?: Action) {
    if (busy) return;
    setBusy(true);
    let saved: Item | undefined;
    try {
      if (draft) {
        saved = item
          ? await api<Item>("requests/" + item.id, "PATCH", {
              ...draft,
              action: "edit",
              version: item.history.length,
            })
          : await api<Item>("requests", "POST", draft);
      }
      let result = saved ?? item;
      if (!result) throw new Error("Missing request.");
      if (action)
        result = await api<Item>("requests/" + result.id, "PATCH", {
          action,
          version: result.history.length,
        });
      const updated = result;
      setSession(
        (previous) =>
          previous && {
            ...previous,
            items: [
              updated,
              ...previous.items.filter((i) => i.id !== updated.id),
            ],
          },
      );
      setNow(Date.now());
      close();
      if (draft) go("All");
      toast.success(action ? labels[action] : "Draft saved");
    } catch (e) {
      if (saved) {
        close();
        go("Draft");
        toast.error("Draft saved. Submission failed. " + message(e));
      } else {
        if (!draft) close();
        toast.error(message(e));
      }
      await load();
    } finally {
      setPending(undefined);
      setBusy(false);
    }
  }
  if (error && !session)
    return (
      <main className="grid min-h-screen place-content-center justify-items-center gap-4">
        <p>{error}</p>
        <Button onClick={() => load()}>
          <RefreshCw />
          Try again
        </Button>
      </main>
    );
  if (!session)
    return (
      <main aria-label="Loading requests" className="space-y-6 p-8">
        <Skeleton className="h-14" />
        <Skeleton className="h-32" />
        <Skeleton className="h-[55vh]" />
      </main>
    );
  const { items, user, gemini } = session;
  const creator = user.role === "Creator";
  const title = viewTitle(view, creator);
  return (
    <div className={cn(!collapsed && "lg:pl-[232px] xl:pl-[248px]")}>
      <Navigation
        key={user.id}
        items={items}
        user={user}
        view={view}
        collapsed={collapsed}
        toggle={() => setCollapsed((v) => !v)}
        switchUser={(id) => {
          if (id !== user.id) void load(id);
        }}
        go={go}
        open={open}
      />
      <main className="mx-auto max-w-[1470px] space-y-5 p-4 pt-6 sm:space-y-6 sm:p-7 xl:px-10 xl:py-9">
        {error && (
          <button className="text-destructive" onClick={() => load()}>
            {error} · Retry
          </button>
        )}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-.04em] sm:text-[30px]">
              {title}
            </h1>
            {session.demo && (
              <p className="mt-1 text-xs text-muted-foreground">
                24-hour demo · Use sample data and switch roles in this browser.
              </p>
            )}
            <p className="mt-1.5 hidden text-sm text-muted-foreground sm:block">
              {view === "All"
                ? creator
                  ? "Create and track your requests in one place."
                  : "Review submitted requests and track your decisions."
                : view === "Activity"
                  ? "Follow the history of requests in your workspace."
                  : view === "Draft"
                    ? "Continue preparing requests before submission."
                    : "Browse requests by their current status."}
            </p>
          </div>
          {creator && view !== "Activity" && (
            <Button className="brand-button" onClick={() => edit()}>
              <Plus className="size-[18px]" />
              New request
            </Button>
          )}
        </div>
        {view === "All" && <Summary items={items} go={go} now={now} />}
        <RequestList
          enabled={gemini}
          onAdvice={onAdvice}
          key={view + user.id + reset}
          items={items}
          creator={creator}
          view={view}
          open={open}
          edit={edit}
          act={(item, action) => setPending({ item, action })}
        />
      </main>
      {modal?.type === "details" && (
        <Details
          enabled={gemini}
          onAdvice={onAdvice}
          creator={creator}
          close={close}
          item={modal.item}
          edit={() => edit(modal.item)}
          act={(action) => setPending({ action, item: modal.item })}
        />
      )}
      {modal?.type === "edit" && (
        <Editor
          item={modal.item}
          enabled={gemini}
          close={close}
          busy={busy}
          save={(draft, submit) =>
            submit
              ? setPending({ action: "submit", item: modal.item, draft })
              : mutate(modal.item, draft)
          }
        />
      )}
      {pending && (
        <Confirm
          busy={busy}
          action={pending.action}
          title={pending.draft?.title ?? pending.item?.title ?? ""}
          close={() => setPending(undefined)}
          run={() => mutate(pending.item, pending.draft, pending.action)}
        />
      )}
    </div>
  );
}
