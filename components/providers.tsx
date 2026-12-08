"use client";

import { useState } from "react";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ThemeProvider, type ThemePreference } from "@/lib/theme";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { ErrorBoundary } from "@/components/error-boundary";
import { ApiRequestError } from "@/lib/api-client";

function QueryProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { push } = useToast();

  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
        queryCache: new QueryCache({
          onError: (error) => {
            if (error instanceof ApiRequestError) {
              if (error.code === "unauthenticated") {
                const here = window.location.pathname + window.location.search;
                router.push(`/sign-in?next=${encodeURIComponent(here)}`);
                return;
              }
              push(error.message, error.status >= 500 ? "danger" : "default");
            }
          },
        }),
      })
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function Providers({
  children,
  initialTheme,
}: {
  children: React.ReactNode;
  initialTheme?: ThemePreference;
}) {
  return (
    <ThemeProvider initialTheme={initialTheme}>
      <ToastProvider>
        <QueryProvider>
          <ErrorBoundary>{children}</ErrorBoundary>
        </QueryProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
