import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { PodMember } from "@/lib/schemas/pod";
import { usePodPresence } from "@/lib/hooks/presence";
import { cn } from "@/lib/utils";

const PRESENCE = {
  online: { label: "Online", dot: "bg-success" },
  away: { label: "Away", dot: "bg-amber-400" },
  offline: { label: "Offline", dot: "bg-muted-foreground/40" },
} as const;

/**
 * Accepts an array of partners rather than fixed partnerA/partnerB props --
 * Trio and Custom Pods use it unchanged. Presence is live (Supabase Realtime,
 * members-only channel): see lib/hooks/presence.tsx.
 */
export function PartnerPresence({ partners }: { partners: PodMember[] }) {
  const presence = usePodPresence();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your people</CardTitle>
      </CardHeader>
      <div className="flex flex-col gap-3">
        {partners.map((partner) => (
          <div key={partner.userId} className="flex items-center gap-3">
            <Avatar>
              <AvatarImage src={partner.avatarUrl ?? undefined} alt={partner.displayName} />
              <AvatarFallback>{partner.displayName.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-fg">
                {partner.displayName}
                {partner.pronouns && (
                  <span className="ml-1 text-xs text-muted-foreground">({partner.pronouns})</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">{partner.localTime} their time</p>
            </div>
            {(() => {
              const p = PRESENCE[presence[partner.userId] ?? "offline"];
              return (
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" data-testid="presence">
                  <span className={cn("h-2.5 w-2.5 rounded-full", p.dot)} aria-hidden />
                  {p.label}
                </span>
              );
            })()}
          </div>
        ))}
      </div>
    </Card>
  );
}
