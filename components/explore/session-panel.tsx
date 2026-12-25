"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Flame, Hourglass, MessageCircle, Sparkles, X } from "lucide-react";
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
import { BoxBreathing, StepTimer } from "@/components/explore/guides";
import { cn } from "@/lib/utils";

/**
 * One Expedition, played as a small game in four stages:
 *   start -> play -> waiting (for the others) -> reveal (everyone's in).
 * The server decides what's visible (answers stay hidden until the reveal);
 * this component only decides how it's presented.
 */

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
  already_contributed: "You've already played this one.",
  session_completed: "This Expedition is already complete.",
};

const HOW_IT_WORKS: Record<SessionView["expedition"]["type"], { label: string; how: string; minutes: string }> = {
  prompt: {
    label: "Share & reveal",
    how: "Everyone answers the same question. Answers stay hidden until you've all shared, then they're revealed together.",
    minutes: "2–3 min",
  },
  quiz: {
    label: "Guess my answer",
    how: "One of you answers honestly. Everyone else guesses what they picked. See who knows who best.",
    minutes: "1–2 min",
  },
  debate: {
    label: "Turn by turn",
    how: "Take turns adding to the conversation. You'll see each turn as soon as it's written.",
    minutes: "5 min",
  },
  skill_challenge: {
    label: "Do it together",
    how: "Follow the steps at the same time (a call helps). Tap done at the end. It counts when you've all finished.",
    minutes: "5–10 min",
  },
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
  const [started, setStarted] = useState(false);
  const nameOf = (id: string) => (id === me ? "You" : (members.find((m) => m.userId === id)?.displayName ?? "Someone"));

  const done = view.session.state === "completed";
  const iPlayed = view.contributedUserIds.includes(me);
  const memberIds = view.turnOrder.length ? view.turnOrder : members.map((m) => m.userId);
  const type = view.expedition.type;
  // Debates have no private "waiting" stage: everyone watches the turns as they land.
  const stage: "start" | "play" | "waiting" | "reveal" = done
    ? "reveal"
    : readOnly
      ? "waiting"
      : type === "debate"
        ? "play"
        : iPlayed
          ? "waiting"
          : started
            ? "play"
            : "start";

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
    <Card data-testid="session-panel" data-state={view.session.state} data-stage={stage} className="overflow-hidden p-0">
      <div className="bg-gradient-to-br from-accent/40 via-surface to-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-surface/80 px-3 py-1 text-xs font-medium text-fg">
            {PILLAR_LABELS[view.expedition.pillar]}
          </span>
          <span className="rounded-full bg-surface/80 px-3 py-1 text-xs text-muted-foreground">
            {HOW_IT_WORKS[type].label}
          </span>
        </div>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-fg" data-testid="expedition-title">
          {view.expedition.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{view.expedition.summary}</p>

        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Who has played">
          {memberIds.map((id) => {
            const has = view.contributedUserIds.includes(id);
            return (
              <li
                key={id}
                data-testid={`progress-${id}`}
                data-done={has}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                  has ? "border-primary/40 bg-primary/15 text-fg" : "border-dashed border-border bg-surface/60 text-muted-foreground"
                )}
              >
                {has ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Hourglass className="h-3.5 w-3.5 motion-safe:animate-pulse" />
                )}
                {nameOf(id)} {has ? "played" : "to play"}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="p-5">
        {stage === "start" && (
          <div className="flex flex-col gap-4" data-testid="stage-start">
            <div className="rounded-xl bg-muted p-4">
              <p className="text-sm font-medium text-fg">How it works · {HOW_IT_WORKS[type].minutes}</p>
              <p className="mt-1 text-sm text-muted-foreground">{HOW_IT_WORKS[type].how}</p>
            </div>
            <Button type="button" size="lg" className="self-start" onClick={() => setStarted(true)}>
              <Sparkles className="h-4 w-4" /> Let&apos;s play
            </Button>
          </div>
        )}

        {stage === "play" && (
          <>
            {type === "prompt" && <PromptPlay {...ctx} />}
            {type === "quiz" && <QuizPlay {...ctx} />}
            {type === "debate" && <DebateBody {...ctx} />}
            {type === "skill_challenge" && <SkillPlay {...ctx} />}
          </>
        )}

        {stage === "waiting" && <Waiting ctx={ctx} />}

        {stage === "reveal" && (
          <div className="flex flex-col gap-4" data-testid="stage-reveal">
            <div className="flex items-center gap-3 rounded-xl bg-primary/10 p-4">
              <Flame className="h-6 w-6 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-fg">Completed together</p>
                <p className="text-sm text-muted-foreground">Everyone played, so today&apos;s streak keys are in.</p>
              </div>
            </div>
            {type === "prompt" && <PromptReveal {...ctx} />}
            {type === "quiz" && <QuizReveal {...ctx} />}
            {type === "debate" && <DebateBody {...ctx} />}
            {type === "skill_challenge" && (
              <p className="text-sm text-muted-foreground">
                {skillContentSchema.parse(view.expedition.content).doneLabel}. Tell each other how it went in Chat.
              </p>
            )}
          </div>
        )}

        {errMessage && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {errMessage}
          </p>
        )}
      </div>
    </Card>
  );
}

// --- shared bits ------------------------------------------------------------

function pendingNames(ctx: Ctx) {
  return ctx.view.turnOrder.filter((id) => !ctx.view.contributedUserIds.includes(id)).map(ctx.nameOf);
}

function Waiting({ ctx }: { ctx: Ctx }) {
  const names = pendingNames(ctx);
  const who = names.join(" and ") || "the others";
  const my = ctx.view.contributions.find((c) => c.userId === ctx.me);
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center" data-testid="stage-waiting">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15">
        <Check className="h-7 w-7 text-primary" />
      </div>
      <p className="font-serif text-xl font-semibold text-fg">You&apos;re in!</p>
      <p className="text-sm text-muted-foreground">
        {ctx.view.expedition.type === "prompt"
          ? `Answers stay hidden until everyone has shared. Waiting for ${who}.`
          : `Everything is revealed once everyone is in. Waiting for ${who}.`}
      </p>
      {my && <MyPick ctx={ctx} contributionId={my.id} />}
      {!ctx.readOnly && (
        <Button asChild size="sm" variant="outline">
          <Link href="/chat">
            <MessageCircle className="h-4 w-4" /> Nudge {names[0] ?? "them"} in Chat
          </Link>
        </Button>
      )}
    </div>
  );
}

function MyPick({ ctx, contributionId }: { ctx: Ctx; contributionId: string }) {
  const value = ctx.decrypted?.get(contributionId);
  if (ctx.view.expedition.type === "quiz") {
    const q = quizContentSchema.parse(ctx.view.expedition.content);
    const a = answerPayloadSchema.safeParse(value);
    const iAmLead = ctx.view.turnOrder[0] === ctx.me;
    return (
      <p className="text-sm text-fg">
        {iAmLead ? "Your answer" : "Your guess"}: <span className="font-medium">{a.success ? q.options[a.data.option] : "…"}</span>
      </p>
    );
  }
  const t = responsePayloadSchema.safeParse(value);
  return t.success ? <Quote who="You">{t.data.text}</Quote> : null;
}

function Quote({ who, children }: { who: string; children: React.ReactNode }) {
  return (
    <div className="w-full rounded-xl bg-muted p-3 text-left">
      <p className="text-xs font-medium text-muted-foreground">{who}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-fg">{children}</p>
    </div>
  );
}

function Locked() {
  return <span className="italic text-muted-foreground">Couldn&apos;t decrypt this one.</span>;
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
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{text.length}/2000</span>
        <Button type="submit" disabled={submitting || !text.trim()}>
          {submitting ? "Sending…" : cta}
        </Button>
      </div>
    </form>
  );
}

// --- prompt -----------------------------------------------------------------

function PromptPlay(ctx: Ctx) {
  const content = promptContentSchema.parse(ctx.view.expedition.content);
  return (
    <div className="flex flex-col gap-4">
      <p className="font-serif text-xl text-fg">{content.question}</p>
      <TextComposer
        label="Your answer"
        placeholder={content.hint}
        cta="Share my answer"
        submitting={ctx.submitting}
        onSubmit={(text) => ctx.submit({ text })}
      />
    </div>
  );
}

function PromptReveal(ctx: Ctx) {
  const content = promptContentSchema.parse(ctx.view.expedition.content);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-fg">{content.question}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {ctx.view.contributions.map((c) => {
          const p = responsePayloadSchema.safeParse(ctx.decrypted?.get(c.id));
          return (
            <Quote key={c.id} who={ctx.nameOf(c.userId)}>
              {p.success ? p.data.text : <Locked />}
            </Quote>
          );
        })}
      </div>
    </div>
  );
}

// --- quiz -------------------------------------------------------------------

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function QuizPlay(ctx: Ctx) {
  const content = quizContentSchema.parse(ctx.view.expedition.content);
  const lead = ctx.view.turnOrder[0] ?? ctx.view.session.leadUserId ?? "";
  const iAmLead = lead === ctx.me;
  const [choice, setChoice] = useState<number | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {iAmLead ? (
          <>
            <span className="font-medium text-fg">You&apos;re the one being guessed today.</span> Pick what&apos;s
            really true for you.
          </>
        ) : (
          <>
            <span className="font-medium text-fg">Guess {ctx.nameOf(lead)}&apos;s answer.</span> How would they
            finish this?
          </>
        )}
      </p>
      <p className="font-serif text-xl text-fg">“{content.question}”</p>
      <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
        {content.options.map((opt, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={choice === i}
            onClick={() => setChoice(i)}
            className={cn(
              "flex items-center gap-3 rounded-2xl border-2 p-4 text-left text-sm transition-all",
              choice === i
                ? "scale-[1.02] border-primary bg-primary/10 text-fg shadow-sm"
                : "border-border text-fg hover:border-primary/40 hover:bg-muted"
            )}
          >
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                choice === i ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              )}
            >
              {LETTERS[i]}
            </span>
            {opt}
          </button>
        ))}
      </div>
      <Button
        type="button"
        size="lg"
        className="self-start"
        disabled={choice === null || ctx.submitting}
        onClick={() => choice !== null && ctx.submit({ option: choice })}
      >
        {ctx.submitting ? "Locking in…" : iAmLead ? "Lock in my answer" : "Lock in my guess"}
      </Button>
    </div>
  );
}

function QuizReveal(ctx: Ctx) {
  const content = quizContentSchema.parse(ctx.view.expedition.content);
  const lead = ctx.view.turnOrder[0] ?? ctx.view.session.leadUserId ?? "";
  const pick = (id: string | undefined) => {
    const c = ctx.view.contributions.find((x) => x.id === id);
    const p = answerPayloadSchema.safeParse(c ? ctx.decrypted?.get(c.id) : undefined);
    return p.success ? p.data.option : null;
  };
  const answer = ctx.view.contributions.find((c) => c.kind === "answer");
  const truth = pick(answer?.id);
  const guesses = ctx.view.contributions.filter((c) => c.kind === "guess");
  const right = guesses.filter((g) => pick(g.id) === truth).length;

  return (
    <div className="flex flex-col gap-3" data-testid="quiz-result">
      <p className="text-center font-serif text-3xl font-semibold text-primary" data-testid="quiz-tally">
        {right} of {guesses.length} guessed right
      </p>
      <p className="text-center text-sm text-muted-foreground">
        {ctx.nameOf(lead)} on “{content.question}”
      </p>
      <ol className="flex flex-col gap-2">
        {content.options.map((opt, i) => {
          const guessers = guesses.filter((g) => pick(g.id) === i).map((g) => ctx.nameOf(g.userId));
          return (
            <li
              key={i}
              className={cn(
                "rounded-xl border-2 p-3 text-sm",
                i === truth ? "border-primary bg-primary/10 font-medium text-fg" : "border-border text-muted-foreground"
              )}
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold">{LETTERS[i]}</span> {opt}
                {i === truth && <span className="ml-auto text-xs text-primary">the real answer</span>}
              </div>
              {guessers.length > 0 && (
                <p className="mt-1 flex items-center gap-1 text-xs">
                  {i === truth ? <Check className="h-3.5 w-3.5 text-success" /> : <X className="h-3.5 w-3.5 text-danger" />}
                  {guessers.join(", ")} guessed this
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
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
          label={content.format === "story" ? "Your turn: write the next part" : "Your turn: make your case"}
          placeholder={content.turnHint}
          cta="Take my turn"
          submitting={ctx.submitting}
          onSubmit={(text) => ctx.submit({ text })}
        />
      )}
      {!done && next && next !== ctx.me && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="waiting-turn">
          <Hourglass className="h-4 w-4 motion-safe:animate-pulse" />
          {ctx.nameOf(next)}&apos;s turn. You&apos;ll see it here as soon as it lands.
        </p>
      )}
    </div>
  );
}

// --- skill challenge --------------------------------------------------------

function SkillPlay(ctx: Ctx) {
  const content = skillContentSchema.parse(ctx.view.expedition.content);
  const [i, setI] = useState(0);
  const step = content.steps[i];
  const last = i === content.steps.length - 1;

  return (
    <div className="flex flex-col gap-4" data-testid="skill-play">
      <div className="flex items-center gap-1.5" aria-label={`Step ${i + 1} of ${content.steps.length}`}>
        {content.steps.map((_, n) => (
          <span
            key={n}
            className={cn("h-1.5 flex-1 rounded-full", n <= i ? "bg-primary" : "bg-muted")}
          />
        ))}
      </div>

      <div className="rounded-2xl bg-muted p-5" key={i}>
        <p className="text-xs font-medium text-muted-foreground">
          Step {i + 1} of {content.steps.length}
        </p>
        <p className="mt-1 font-serif text-xl font-semibold text-fg">{step.title}</p>
        <p className="mt-2 text-sm text-fg">{step.body}</p>
        {step.seconds && (
          <div className="mt-5">
            <StepTimer seconds={step.seconds}>
              {step.guide === "box-breath"
                ? (elapsed, running) => <BoxBreathing elapsedMs={elapsed} running={running} />
                : undefined}
            </StepTimer>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => setI((n) => n - 1)}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        {last ? (
          <Button type="button" disabled={ctx.submitting} onClick={() => ctx.submit(null)}>
            <Check className="h-4 w-4" /> {ctx.submitting ? "Sending…" : content.doneLabel}
          </Button>
        ) : (
          <Button type="button" onClick={() => setI((n) => n + 1)}>
            Next step <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
