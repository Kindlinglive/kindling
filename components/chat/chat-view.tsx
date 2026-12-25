"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, PenLine, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiRequestError } from "@/lib/api-client";
import {
  ChatSendError,
  fetchOlderMessages,
  useChatMessages,
  useMarkChatRead,
  useSendChatMessage,
} from "@/lib/hooks/chat";
import { CHAT_LIMITS, type ChatMessage } from "@/lib/schemas/chat";
import type { PodMember } from "@/lib/schemas/pod";
import { MessageBubble } from "@/components/chat/message-bubble";
import { VoiceRecorder } from "@/components/chat/voice-recorder";
import { DoodlePad } from "@/components/chat/doodle";

export function ChatView({
  podId,
  privateKey,
  me,
  members,
}: {
  podId: string;
  privateKey: string;
  me: string;
  members: PodMember[];
}) {
  const latest = useChatMessages(podId);
  const send = useSendChatMessage(podId, privateKey);
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"text" | "voice" | "doodle">("text");
  const bottom = useRef<HTMLDivElement | null>(null);

  const latestMessages = latest.data?.messages ?? [];
  const seen = new Set(latestMessages.map((m) => m.id));
  const messages = [...older.filter((m) => !seen.has(m.id)), ...latestMessages];
  const newestId = latestMessages[latestMessages.length - 1]?.id;

  useMarkChatRead(newestId);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [newestId]);

  // Jump to a message linked from the dashboard ("New doodle from…").
  useEffect(() => {
    if (!latest.data || typeof window === "undefined" || !window.location.hash.startsWith("#msg-")) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [latest.data]);

  const loadOlder = async () => {
    const first = messages[0];
    if (!first) return;
    const page = await fetchOlderMessages(first.createdAt);
    setOlder((o) => [...page.messages, ...o]);
    setHasOlder(page.hasMore);
  };

  const err = send.error;
  const errMessage =
    err instanceof ChatSendError
      ? err.message
      : err instanceof ApiRequestError && err.code === "rate_limited"
        ? "You're sending a lot at once. Give it a minute."
        : err instanceof ApiRequestError && err.status === 429
          ? err.message
          : err
            ? "Couldn't send that. Try again."
            : null;

  return (
    <div className="flex min-h-[60vh] flex-col">
      <div className="flex flex-1 flex-col gap-3 pb-4" data-testid="chat-messages">
        {(hasOlder ?? latest.data?.hasMore) && (
          <Button type="button" size="sm" variant="ghost" className="self-center" onClick={loadOlder}>
            Load earlier messages
          </Button>
        )}
        {latest.isLoading && <p className="text-center text-sm text-muted-foreground">Loading messages…</p>}
        {latest.data && messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Say hello. Everything here is end-to-end encrypted, so only your Pod can read it.
          </p>
        )}
        {messages.map((m) => (
          <MessageBubble key={m.id} message={m} podId={podId} privateKey={privateKey} me={me} members={members} />
        ))}
        <div ref={bottom} />
      </div>

      <div className="sticky bottom-20 rounded-2xl border border-border bg-surface p-3 shadow-sm md:bottom-4">
        {errMessage && (
          <p role="alert" className="mb-2 text-xs text-danger">
            {errMessage}
          </p>
        )}
        {mode === "voice" && (
          <VoiceRecorder
            onCancel={() => setMode("text")}
            onRecorded={(audio, meta) => {
              setMode("text");
              send.mutate({ kind: "voice", audio, meta });
            }}
          />
        )}
        {mode === "doodle" && (
          <DoodlePad
            sending={send.isPending}
            onCancel={() => setMode("text")}
            onSend={(doodle) => send.mutate({ kind: "doodle", doodle }, { onSuccess: () => setMode("text") })}
          />
        )}
        {mode === "text" && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (!t) return;
              send.mutate({ kind: "text", text: t }, { onSuccess: () => setText("") });
            }}
          >
            <Button type="button" size="icon" variant="ghost" aria-label="Record a voice note" onClick={() => setMode("voice")}>
              <Mic className="h-5 w-5" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Draw a doodle" onClick={() => setMode("doodle")}>
              <PenLine className="h-5 w-5" />
            </Button>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={1}
              maxLength={CHAT_LIMITS.textChars}
              placeholder="Message your Pod"
              aria-label="Message"
              className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim() || send.isPending}>
              <SendHorizontal className="h-5 w-5" />
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
