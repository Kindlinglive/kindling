"use client";

import { useTheme, type ThemePreference } from "@/lib/theme";
import { useUpdateProfile } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Cream" },
  { value: "dark", label: "Twilight" },
  { value: "system", label: "System" },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const updateProfile = useUpdateProfile();

  const onSelect = (value: ThemePreference) => {
    setTheme(value);
    updateProfile.mutate({ themePreference: value });
  };

  return (
    <div className="flex rounded-xl border border-border p-1">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onSelect(opt.value)}
          className={cn(
            "flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
            theme === opt.value ? "bg-primary text-primary-foreground" : "text-fg hover:bg-muted"
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
