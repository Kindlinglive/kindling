"use client";

import { useState } from "react";
import { Check, CircleDashed, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiRequestError } from "@/lib/api-client";
import { useDecryptedContributions, useSubmitContribution } from "@/lib/hooks/explore";
import {
  PILLAR_LABELS,
  answerPayloadSchema,
  debateContentSchema,
  promptContentSchema,
  quizContentSchema,
  responsePayloadSchema,
  skillContentSchema,
  turnPayloadSchema,
  type SessionView,
} from "@/lib/schemas/explore";
import type { PodMember } from "@/lib/schemas/pod";
import { cn } from "@/lib/utils";

type Ctx = {
  view: SessionView;
  me: string;
  nameOf: (userId: string) => string;
  decrypted: Map<string, unknown> | null;
  submit: (payload: unknown | null) => void;
  submitting: boolean;
  readOnly: boolean;
};

const ERROR_COPY: Record<string, string> = {
  session_not_today: "It's already a different day where you are. Refresh to get today's Expedition.",
  not_your_turn: "Hold on, it's someone else's turn.",
  already_contributed: "You've already taken part in this one.",
  session_completed: "This Expedition is already complete.",
};

export function SessionPanel({
  view,
  podId,
  privateKey,
  me,
  members,
  readOnly = false,
}: {
  view: SessionView;
  podId: string;
  privateKey: string;
  me: string;
  members: PodMember[];
  /** Activity-card mode: show the result, never a form. */
  readOnly?: boolean;
}) {
  const submit = useSubmitContribution(podId, privateKey);
  const decrypted = useDecryptedContributions(podId, privateKey, view.contributions);
  const nameOf = (id: string) => (id === me ? "You" : (members.find((m) => m.userId === id)?.displayName ?? "Someone"));
  const done = view.session.state === "completed";
  const memberIds = view.turnOrder.length ? view.turnOrder : members.map((m) => m.userId);

  const ctx: Ctx = {
    view,
    me,
    nameOf,
    decrypted,
    readOnly,
    submitting: submit.isPending,
    submit: (payload) => submit.mutate({ sessionId: view.session.id, payload }),
  };

  const err = submit.error;
  const errMessage =
    err instanceof ApiRequestError ? (ERROR_COPY[err.code] ?? err.message) : err ? "Something went wrong. Try again." : null;

  return (
    <Card data-testid="session-panel" data-state={view.session.state}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-accent/40 px-3 py-1 text-xs font-medium text-accent-foreground">
          {PILLAR_LABELS[view.expedition.pillar]}
        </span>
        {done && (
          <span className="flex items-center gap-1 rounded-full bg-success/15 px-3 py-1 text-xs font-medium text-success">
            <Check className="h-3.5 w-3.5" /> Completed together
          </span>
        )}
      </div>
      <h2 className="mt-3 font-serif text-xl font-semibold text-fg" data-testid="expedition-title">
        {view.expedition.title}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{view.expedition.summary}</p>

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Who has taken part">
        {memberIds.map((id) => {
          const has = view.contributedUserIds.includes(id);
          return (
            <li
              key={id}
              data-testid={`progress-${id}`}
              data-done={has}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                has ? "border-primary/40 bg-primary/10 text-fg" : "border-dashed border-border text-muted-foreground"
              )}
            >
              {has ? <Check className="h-3.5 w-3.5 text-primary" /> : <CircleDashed className="h-3.5 w-3.5" />}
              {nameOf(id)}
            </li>
          );
        })}
      </ul>

      <div className="mt-5">
        {view.expedition.type === "prompt" && <PromptBody {...ctx} />}
        {view.expedition.type === "quiz" && <QuizBody {...ctx} />}
        {view.expedition.type === "debate" && <DebateBody {...ctx} />}
        {view.expedition.type === "skill_challenge" && <SkillBody {...ctx} />}
      </div>

      {errMessage && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errMessage}
        </p>
      )}
    </Card>
  );
}

function mine(ctx: Ctx) {
  return ctx.view.contributions.find((c) => c.userId === ctx.me);
}

function waitingFor(ctx: Ctx) {
  const pending = ctx.view.turnOrder.filter((id) => !ctx.view.contributedUserIds.includes(id));
  return pending.map(ctx.nameOf).join(" and ");
}

function TextComposer({
  label,
  placeholder,
  cta,
  onSubmit,
  submitting,
}: {
  label: string;
  placeholder?: string;
  cta: string;
  onSubmit: (text: string) => void;
  submitting: boolean;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSubmit(text.trim());
      }}
    >
      <label htmlFor="expedition-text" className="text-sm font-medium text-fg">
        {label}
      </label>
      <textarea
        id="expedition-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
        rows={4}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-primary"
      />
      <Button type="submit" size="sm" className="self-start" disabled={submitting || !text.trim()}>
        {submitting ? "Sending…" : cta}
      </Button>
    </form>
  );
}

function Quote({ who, children }: { who: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-muted p-3">
      <p className="text-xs font-medium text-muted-foreground">{who}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-fg">{children}</p>
    </div>
  );
}

function Locked() {
  return <span className="italic text-muted-foreground">Couldn&apos;t decrypt this one.</span>;
}

// --- prompt -----------------------------------------------------------------

function PromptBody(ctx: Ctx) {
  const content = promptContentSchema.parse(ctx.view.expedition.content);
  const my = mine(ctx);
  const done = ctx.view.session.state === "completed";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-fg">{content.question}</p>
      {!my && !done && !ctx.readOnly && (
        <TextComposer
          label="Your answer"
          placeholder={content.hint}
          cta="Share my answer"
          submitting={ctx.submitting}
          onSubmit={(text) => ctx.submit({ text })}
        />
      )}
      {(done ? ctx.view.contributions : my ? [my] : []).map((c) => {
        const p = responsePayloadSchema.safeParse(ctx.decrypted?.get(c.id));
        return (
          <Quote key={c.id} who={ctx.nameOf(c.userId)}>
            {p.success ? p.data.text : <Locked />}
          </Quote>
        );
      })}
      {my && !done && (
        <p className="text-sm text-muted-foreground">
          Answers stay hidden until everyone has shared. Waiting for {waitingFor(ctx)}.
        </p>
      )}
    </div>
  );
}

// --- quiz -------------------------------------------------------------------

function QuizBody(ctx: Ctx) {
  const content = quizContentSchema.parse(ctx.view.expedition.content);
  const lead = ctx.view.turnOrder[0] ?? ctx.view.session.leadUserId ?? "";
  const iAmLead = lead === ctx.me;
  const my = mine(ctx);
  const done = ctx.view.session.state === "completed";
  const [choice, setChoice] = useState<number | null>(null);

  const pick = (id: string | undefined) => {
    const c = ctx.view.contributions.find((x) => x.id === id);
    const p = answerPayloadSchema.safeParse(c ? ctx.decrypted?.get(c.id) : undefined);
    return p.success ? p.data.option : null;
  };

  if (done) {
    const answer = ctx.view.contributions.find((c) => c.kind === "answer");
    const truth = pick(answer?.id);
    const guesses = ctx.view.contributions.filter((c) => c.kind === "guess");
    const right = guesses.filter((g) => pick(g.id) === truth).length;
    return (
      <div className="flex flex-col gap-3" data-testid="quiz-result">
        <p className="text-sm text-fg">
          <span className="font-medium">{ctx.nameOf(lead)}</span> on “{content.question}”
        </p>
        <ol className="flex flex-col gap-2">
          {content.options.map((opt, i) => (
            <li
              key={i}
              className={cn(
                "rounded-xl border p-3 text-sm",
                i === truth ? "border-primary bg-primary/10 font-medium text-fg" : "border-border text-muted-foreground"
              )}
            >
              {opt}
              {i === truth && <span className="ml-2 text-xs text-primary">← the real answer</span>}
            </li>
          ))}
        </ol>
        <ul className="flex flex-col gap-1">
          {guesses.map((g) => {
            const ok = pick(g.id) === truth;
            const p = pick(g.id);
            return (
              <li key={g.id} className="flex items-center gap-2 text-sm text-fg">
                {ok ? <Check className="h-4 w-4 text-success" /> : <X className="h-4 w-4 text-danger" />}
                {ctx.nameOf(g.userId)} guessed “{p === null ? "?" : content.options[p]}”
              </li>
            );
          })}
        </ul>
        <p className="text-sm font-medium text-fg" data-testid="quiz-tally">
          {right} of {guesses.length} guessed right
        </p>
      </div>
    );
  }

  if (my) {
    const p = pick(my.id);
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-fg">
          {iAmLead ? "Your answer" : "Your guess"}: <span className="font-medium">{p === null ? "…" : content.options[p]}</span>
        </p>
        <p className="text-muted-foreground">Everything is revealed once everyone is in. Waiting for {waitingFor(ctx)}.</p>
      </div>
    );
  }

  if (ctx.readOnly) return null;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (choice !== null) ctx.submit({ option: choice });
      }}
    >
      <p className="text-sm text-fg">
        {iAmLead ? (
          <>
            <span className="font-medium">You&apos;re answering today.</span> Pick what&apos;s really true. Everyone
            else will guess.
          </>
        ) : (
          <>
            How would <span className="font-medium">{ctx.nameOf(lead)}</span> finish this?
          </>
        )}
      </p>
      <p className="font-serif text-lg text-fg">“{content.question}”</p>
      <div role="radiogroup" className="flex flex-col gap-2">
        {content.options.map((opt, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={choice === i}
            onClick={() => setChoice(i)}
            className={cn(
              "rounded-xl border p-3 text-left text-sm transition-colors",
              choice === i ? "border-primary bg-primary/10 text-fg" : "border-border text-fg hover:bg-muted"
            )}
          >
            {opt}
          </button>
        ))}
      </div>
      <Button type="submit" size="sm" className="self-start" disabled={choice === null || ctx.submitting}>
        {ctx.submitting ? "Sending…" : iAmLead ? "Lock in my answer" : "Lock in my guess"}
      </Button>
    </form>
  );
}

// --- debate / story ---------------------------------------------------------

function DebateBody(ctx: Ctx) {
  const content = debateContentSchema.parse(ctx.view.expedition.content);
  const done = ctx.view.session.state === "completed";
  const next = ctx.view.turnOrder[ctx.view.contributedUserIds.length];
  const turns = [...ctx.view.contributions].sort((a, b) => a.seq - b.seq);

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-xl border border-dashed border-border p-3 font-serif text-base italic text-fg">
        {content.opening}
      </p>
      {turns.map((t) => {
        const p = turnPayloadSchema.safeParse(ctx.decrypted?.get(t.id));
        return (
          <Quote key={t.id} who={ctx.nameOf(t.userId)}>
            {p.success ? p.data.text : <Locked />}
          </Quote>
        );
      })}
      {!done && !ctx.readOnly && next === ctx.me && (
        <TextComposer
          label={content.format === "story" ? "Write the next part" : "Make your case"}
          placeholder={content.turnHint}
          cta="Take my turn"
          submitting={ctx.submitting}
          onSubmit={(text) => ctx.submit({ text })}
        />
      )}
      {!done && next && next !== ctx.me && (
        <p className="text-sm text-muted-foreground" data-testid="waiting-turn">
          {ctx.nameOf(next)}&apos;s turn. You&apos;ll see it here as soon as it lands.
        </p>
      )}
    </div>
  );
}

// --- skill challenge --------------------------------------------------------

function SkillBody(ctx: Ctx) {
  const content = skillContentSchema.parse(ctx.view.expedition.content);
  const my = mine(ctx);
  const done = ctx.view.session.state === "completed";

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {content.steps.map((s, i) => (
          <li key={i} className="rounded-xl bg-muted p-3 text-sm">
            <p className="font-medium text-fg">
              {i + 1}. {s.title}
            </p>
            <p className="mt-1 text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
      {!my && !done && !ctx.readOnly && (
        <Button type="button" size="sm" className="self-start" disabled={ctx.submitting} onClick={() => ctx.submit(null)}>
          {ctx.submitting ? "Sending…" : content.doneLabel}
        </Button>
      )}
      {my && !done && <p className="text-sm text-muted-foreground">Nice. Waiting for {waitingFor(ctx)}.</p>}
    </div>
  );
}
