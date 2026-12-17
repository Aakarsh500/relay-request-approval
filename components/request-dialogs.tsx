import { useState } from "react";
import {
  Pencil,
  Sparkles,
  Check,
  CircleDashed,
  Send,
  Save,
} from "lucide-react";
import {
  type Advice,
  type Draft,
  type Action,
  type Item,
  type Category,
  categories,
  people,
  draftSchema,
} from "@/lib/model";
import { api, message } from "@/lib/client";
import { toast } from "sonner";
import { Badge, CategoryIcon, EventLine, Spin } from "./presentation";
import { actionsFor, icons, verbs } from "./request-list";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "./ui/sheet";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "./ui/select";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogHeader,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "./ui/alert-dialog";

type Base = { close: () => void; busy: boolean };
export function Editor({
  item,
  enabled,
  busy,
  close,
  save,
}: Base & {
  item?: Item;
  enabled: boolean;
  save: (draft: Draft, submit: boolean) => void;
}) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [category, setCategory] = useState<Category>(item?.category ?? "Other");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [advice, setAdvice] = useState<Advice>();
  const [discard, setDiscard] = useState(false);
  const dirty =
    title !== (item?.title ?? "") ||
    description !== (item?.description ?? "") ||
    category !== (item?.category ?? "Other");
  function validate() {
    const parsed = draftSchema.safeParse({ title, description, category });
    setError(parsed.success ? "" : parsed.error.issues[0].message);
    return parsed.data;
  }
  async function check() {
    const input = validate();
    if (!input) return;
    setChecking(true);
    try {
      setAdvice(
        await api<Advice>("check", "POST", {
          title: input.title,
          description: input.description,
        }),
      );
    } catch (e) {
      toast.error(message(e));
    } finally {
      setChecking(false);
    }
  }
  function requestClose() {
    if (!busy) {
      if (dirty) setDiscard(true);
      else close();
    }
  }
  return (
    <Dialog open onOpenChange={requestClose}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-[540px]">
        <div>
          <DialogTitle>{item ? "Edit draft" : "New request"}</DialogTitle>
          <DialogDescription className="mt-1.5">
            Save a draft or submit it to a reviewer.
          </DialogDescription>
        </div>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const draft = validate();
            if (draft) save(draft, false);
          }}
        >
          <label className="block font-medium">
            Title
            <input
              className="field mt-1.5"
              required
              disabled={checking || busy}
              maxLength={120}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setAdvice(undefined);
                setError("");
              }}
              placeholder="What do you need?"
            />
          </label>
          <div>
            <label className="font-medium" htmlFor="category">
              Category
            </label>
            <Select
              value={category}
              onValueChange={(v) => setCategory(v as Category)}
            >
              <SelectTrigger
                id="category"
                className="mt-1.5 h-10! w-full shadow-none"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="block font-medium">
            Description
            <textarea
              required
              disabled={checking || busy}
              className="field mt-1.5 block min-h-28 resize-y"
              value={description}
              maxLength={3000}
              onChange={(e) => {
                setDescription(e.target.value);
                setAdvice(undefined);
                setError("");
              }}
              placeholder="Include the reason, timing, and any relevant details."
            />
          </label>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="rounded-xl border border-indigo-200/60 bg-indigo-50/65 p-3.5 dark:border-indigo-400/20 dark:bg-indigo-400/10">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold text-indigo-700 dark:text-indigo-300">
                <Sparkles size={16} />
                Jev draft check
              </h3>
              {enabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy || checking}
                  onClick={check}
                >
                  {checking ? (
                    <>
                      <Spin />
                      Checking…
                    </>
                  ) : advice ? (
                    "Recheck"
                  ) : (
                    "Check draft"
                  )}
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {enabled
                ? "Optional. Checking sends only the title and description to TypeSafe."
                : "Check for missing details and get a category suggestion. Live checks are off."}
            </p>
            {!enabled && (
              <details className="mt-2 text-xs leading-5">
                <summary className="cursor-pointer font-medium text-indigo-700 dark:text-indigo-300">
                  See an example and setup
                </summary>
                <p className="mt-2">
                  For “I need editor access to Figma”, Jev could suggest{" "}
                  <strong>Access</strong> and ask you to explain why you need
                  it.
                </p>
                <p className="mt-1">
                  To enable checks, add <code>TYPESAFE_API_KEY</code> to{" "}
                  <code>.env.local</code> and restart Relay.
                </p>
              </details>
            )}
            {advice && (
              <div aria-live="polite" className="mt-3 space-y-2 text-[13px]">
                {[
                  {
                    ok: advice.clear,
                    text: advice.clear
                      ? "The requested action is clear."
                      : "Specify what the reviewer should authorize.",
                  },
                  {
                    ok: advice.reason,
                    text: advice.reason
                      ? "You’ve explained why you need it."
                      : "Add a reason or explain who will benefit.",
                  },
                ].map(({ ok, text }) => (
                  <p className="flex items-center gap-2" key={text}>
                    {ok ? (
                      <Check size={15} className="text-emerald-600" />
                    ) : (
                      <CircleDashed size={15} className="text-amber-600" />
                    )}
                    {text}
                  </p>
                ))}
                <div className="flex items-center justify-between border-t pt-2">
                  {advice.category
                    ? "Suggested category · " + advice.category
                    : "No clear category. Choose one above."}
                  {advice.category && advice.category !== category && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setCategory(advice.category!)}
                    >
                      Apply
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variant="outline" type="submit" disabled={busy || checking}>
              {busy ? <Spin /> : <Save />}Save draft
            </Button>
            <Button
              type="button"
              className="brand-button h-9"
              disabled={busy || checking}
              onClick={() => {
                const data = validate();
                if (data) save(data, true);
              }}
            >
              <Send />
              Submit for review
            </Button>
          </div>
        </form>
        {discard && (
          <Confirm
            busy={false}
            close={() => setDiscard(false)}
            action="discard"
            run={close}
            title=""
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function Details({
  item,
  creator,
  close,
  edit,
  act,
}: {
  item: Item;
  creator: boolean;
  close: () => void;
  edit: () => void;
  act: (a: Action) => void;
}) {
  return (
    <Sheet open onOpenChange={close}>
      <SheetContent className="w-full gap-0 overflow-auto sm:max-w-[480px]">
        <div className="flex items-center gap-3 border-b p-6">
          <CategoryIcon category={item.category} />
          <SheetDescription>
            {item.id} · {item.category}
          </SheetDescription>
        </div>
        <div className="flex-1 p-6">
          <Badge status={item.status} />
          <SheetTitle className="my-3 text-2xl wrap-anywhere">
            {item.title}
          </SheetTitle>
          <p className="mb-6 text-xs text-muted-foreground">
            Created by {people.find((p) => p.id === item.createdBy)?.name}
          </p>
          <h3 className="mb-2 font-semibold">Description</h3>
          <p className="leading-6 whitespace-pre-wrap text-muted-foreground wrap-anywhere">
            {item.description}
          </p>
          <h3 className="mt-7 mb-5 border-t pt-6 font-semibold">
            Activity timeline
          </h3>
          <ol>
            {item.history.map((e, i) => (
              <EventLine event={e} key={i} />
            ))}
          </ol>
        </div>
        {actionsFor(item, creator).length > 0 && (
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-background p-4">
            {item.status === "Draft" && (
              <Button variant="outline" onClick={edit}>
                <Pencil />
                Edit draft
              </Button>
            )}
            {actionsFor(item, creator)
              .reverse()
              .map((a) => {
                const Icon = icons[a];
                return (
                  <Button
                    key={a}
                    variant={
                      a === "cancel" || a === "reject" ? "outline" : "default"
                    }
                    onClick={() => act(a)}
                  >
                    <Icon />
                    {verbs[a]}
                  </Button>
                );
              })}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
export function Confirm({
  action,
  title,
  run,
  busy,
  close,
}: Base & { action: Action | "discard"; title: string; run: () => void }) {
  const options = {
    discard: [
      "Discard changes?",
      "Unsaved edits will be lost.",
      "Discard changes",
    ],
    submit: [
      "Submit for review?",
      "The reviewer will see this request. You can cancel it until a decision is made.",
      "Submit request",
    ],
    approve: [
      "Approve request?",
      "This decision is final and will appear in the creator’s timeline.",
      "Approve request",
    ],
    reject: [
      "Reject request?",
      "This decision is final and will appear in the creator’s timeline.",
      "Reject request",
    ],
    cancel: [
      "Cancel request?",
      "This will close the request permanently.",
      "Cancel request",
    ],
  };
  const [heading, copy, label] = options[action];
  return (
    <AlertDialog
      open
      onOpenChange={() => {
        if (!busy) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{heading}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {title && (
              <strong className="mb-2 block text-foreground">{title}</strong>
            )}
            {copy}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
          <Button
            variant={
              action === "submit" || action === "approve"
                ? "default"
                : "destructive"
            }
            onClick={run}
            disabled={busy}
          >
            {busy && <Spin />}
            {label}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
