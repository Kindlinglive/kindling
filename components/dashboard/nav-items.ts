import { Home, Compass, MessageCircle, Settings } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: Home, comingSoon: false },
  { href: "/explore", label: "Explore", icon: Compass, comingSoon: true },
  { href: "/chat", label: "Chat", icon: MessageCircle, comingSoon: true },
  { href: "/settings", label: "Settings", icon: Settings, comingSoon: false },
] as const;
