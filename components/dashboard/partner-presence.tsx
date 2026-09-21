import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { PodMember } from "@/lib/schemas/pod";

/**
 * Accepts an array of partners rather than fixed partnerA/partnerB props --
 * Trio (and Custom) Pods reuse this unchanged once they're fully built.
 */
export function PartnerPresence({ partners }: { partners: PodMember[] }) {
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
            {/* Static for now -- real presence via Supabase Realtime is a later-phase addition, see /docs/decisions.md */}
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-success" title="Online" />
          </div>
        ))}
      </div>
    </Card>
  );
}
