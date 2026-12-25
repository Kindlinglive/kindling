"use client";

import Link from "next/link";
import { Compass, PenLine, MessageCircle, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useTodaySession } from "@/lib/hooks/explore";
import type { DashboardResponse } from "@/lib/schemas/pod";

/** Today's Expedition call-to-action. */
export function TodayExpeditionCard({ me }: { me: string | undefined }) {
  const today = useTodaySession();
  if (!today.data || today.data === "incomplete") return null;
  const v = today.data;
  const mineDone = !!me && v.contributedUserIds.includes(me);
  const done = v.session.state === "completed";

  return (
    <Link href="/explore" data-testid="today-expedition-cta">
      <Card className="flex items-center gap-4 transition-colors hover:bg-muted">
        <Compass className="h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Today&apos;s Expedition</p>
          <p className="truncate font-medium text-fg">{v.expedition.title}</p>
          <p className="text-xs text-muted-foreground">
            {done
              ? "Completed together. Your keys are in."
              : mineDone
                ? "You're done. Waiting on the others."
                : "Your turn. Takes a few minutes."}
          </p>
        </div>
        <ChevronRight className="h-5 w-5 text-muted-foreground" />
      </Card>
    </Link>
  );
}

/**
 * In-app doodle delivery. A home-screen widget isn't possible from a web
 * app (see /docs/decisions.md), so a new doodle surfaces here and in Chat.
 */
export function ChatNudgeCard({ data }: { data: DashboardResponse }) {
  const { latestUnreadDoodle, unreadCount } = data.chat;
  if (latestUnreadDoodle) {
    const from = data.members.find((m) => m.userId === latestUnreadDoodle.senderId)?.displayName ?? "your Pod";
    return (
      <Link href={`/chat#msg-${latestUnreadDoodle.messageId}`} data-testid="new-doodle-card">
        <Card className="flex items-center gap-4 border-primary/40 bg-accent/20 transition-colors hover:bg-accent/30">
          <PenLine className="h-6 w-6 shrink-0 text-primary" />
          <div className="flex-1">
            <p className="font-medium text-fg">New doodle from {from}</p>
            <p className="text-xs text-muted-foreground">Tap to see it.</p>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Card>
      </Link>
    );
  }
  if (unreadCount > 0) {
    return (
      <Link href="/chat" data-testid="unread-chat-card">
        <Card className="flex items-center gap-4 transition-colors hover:bg-muted">
          <MessageCircle className="h-6 w-6 shrink-0 text-primary" />
          <p className="flex-1 text-sm text-fg">
            {unreadCount === 1 ? "1 new message" : `${unreadCount} new messages`} in Chat
          </p>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Card>
      </Link>
    );
  }
  return null;
}
