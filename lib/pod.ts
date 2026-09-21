import type { PodStructure } from "@/lib/schemas/common";

/** Mirrors the SQL function public.pod_max_members -- keep these in sync. */
export function podMaxMembers(structure: PodStructure): number {
  switch (structure) {
    case "couple":
      return 2;
    case "trio":
      return 3;
    default:
      return 6;
  }
}
