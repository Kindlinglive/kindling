"use client";

import { useEffect, useState } from "react";
import { Compass } from "lucide-react";
import { decryptJson, type CipherPurpose } from "@/lib/e2ee";
import {
  doodleSchema,
  textPayloadSchema,
  voiceMetaSchema,
  type ChatMessage,
  type Doodle,
  type VoiceMeta,
} from "@/lib/schemas/chat";
import type { PodMember } from "@/lib/schemas/pod";
import { useSessionView } from "@/lib/hooks/explore";
import { SessionPanel } from "@/components/explore/session-panel";
import { VoiceNote } from "@/components/chat/voice-note";
import { DoodleView } from "@/components/chat/doodle";
import { cn } from "@/lib/utils";

type Decrypted =
  | { kind: "text"; text: string }
  | { kind: "doodle"; doodle: Doodle }
  | { kind: "voice"; meta: VoiceMeta }
  | { kind: "error" };

const PURPOSE: Record<"text" | "doodle" | "voice", CipherPurpose> = {
  text: "chat:text",
  doodle: "chat:doodle",
  voice: "chat:voice-meta",
};

function useDecryptedMessage(m: ChatMessage, podId: string, privateKey: string): Decrypted | null {
  const [out, setOut] = useState<Decrypted | null>(null);
  useEffect(() => {
    if (m.kind === "activity" || !m.ciphertext) return;
    const kind = m.kind;
    let cancelled = false;
    decryptJson({ podId, privateKey, purpose: PURPOSE[kind], itemId: m.id }, m.ciphertext)
      .then((value): Decrypted => {
        if (kind === "text") {
          const p = textPayloadSchema.safeParse(value);
          return p.success ? { kind: "text", text: p.data.text } : { kind: "error" };
        }
        if (kind === "doodle") {
          const p = doodleSchema.safeParse(value);
          return p.success ? { kind: "doodle", doodle: p.data } : { kind: "error" };
        }
        const p = voiceMetaSchema.safeParse(value);
        return p.success ? { kind: "voice", meta: p.data } : { kind: "error" };
      })
      .catch((): Decrypted => ({ kind: "error" }))
      .then((d) => !cancelled && setOut(d));
    return () => {
      cancelled = true;
    };
  }, [m.id, m.kind, m.ciphertext, podId, privateKey]);
  return out;
}

function ActivityCard({
  message,
  podId,
  privateKey,
  me,
  members,
}: {
  message: ChatMessage;
  podId: string;
  privateKey: string;
  me: string;
  members: PodMember[];
}) {
  const [open, setOpen] = useState(false);
  const session = useSessionView(open ? message.sessionId : null);
  return (
    <div className="mx-auto w-full max-w-md" data-testid="activity-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 rounded-2xl border border-primary/30 bg-accent/20 p-3 text-left"
      >
        <Compass className="h-5 w-5 shrink-0 text-primary" />
        <span className="text-sm text-fg">
          <span className="font-medium">Expedition complete!</span> Everyone took part.{" "}
          <span className="text-primary">{open ? "Hide" : "See what you all said"}</span>
        </span>
      </button>
      {open && (
        <div className="mt-2">
          {session.isLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
          {session.data && (
            <SessionPanel view={session.data} podId={podId} privateKey={privateKey} me={me} members={members} readOnly />
          )}
        </div>
      )}
    </div>
  );
}

export function MessageBubble({
  message,
  podId,
  privateKey,
  me,
  members,
}: {
  message: ChatMessage;
  podId: string;
  privateKey: string;
  me: string;
  members: PodMember[];
}) {
  const decrypted = useDecryptedMessage(message, podId, privateKey);

  if (message.kind === "activity") {
    return <ActivityCard message={message} podId={podId} privateKey={privateKey} me={me} members={members} />;
  }

  const mine = message.senderId === me;
  const sender = members.find((m) => m.userId === message.senderId)?.displayName ?? "Someone";
  const time = new Date(message.createdAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  return (
    <div
      id={`msg-${message.id}`}
      className={cn("flex flex-col", mine ? "items-end" : "items-start")}
      data-testid="chat-message"
      data-kind={message.kind}
    >
      {!mine && members.length > 2 && <span className="mb-0.5 px-2 text-[11px] text-muted-foreground">{sender}</span>}
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
          mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted text-fg",
          decrypted?.kind === "doodle" && "w-64 bg-transparent p-0",
          decrypted?.kind === "voice" && !mine && "bg-muted",
          decrypted?.kind === "voice" && mine && "bg-accent/40 text-fg"
        )}
      >
        {!decrypted && <span className="opacity-60">…</span>}
        {decrypted?.kind === "error" && <span className="italic opacity-70">Couldn&apos;t decrypt this message.</span>}
        {decrypted?.kind === "text" && <p className="whitespace-pre-wrap break-words">{decrypted.text}</p>}
        {decrypted?.kind === "doodle" && <DoodleView doodle={decrypted.doodle} className="border border-border" />}
        {decrypted?.kind === "voice" && message.mediaPath && (
          <VoiceNote
            meta={decrypted.meta}
            mediaPath={message.mediaPath}
            decryptCtx={{ podId, privateKey, itemId: message.id }}
          />
        )}
      </div>
      <span className="mt-0.5 px-2 text-[10px] text-muted-foreground">{time}</span>
    </div>
  );
}
