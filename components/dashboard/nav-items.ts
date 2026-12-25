import { Home, Compass, MessageCircle, Settings } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: Home, comingSoon: false },
  { href: "/explore", label: "Explore", icon: Compass, comingSoon: false },
  { href: "/chat", label: "Chat", icon: MessageCircle, comingSoon: false },
  { href: "/settings", label: "Settings", icon: Settings, comingSoon: false },
] as const;
