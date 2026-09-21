"use client";

import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Props = { children: ReactNode };
type State = { hasError: boolean };

/** Shared error boundary so components never need ad hoc per-component error UI. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[Kindling] Unhandled UI error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-8 text-center">
          <p className="font-serif text-lg text-fg">Something went wrong.</p>
          <p className="text-sm text-muted-foreground">
            Try reloading the page. If this keeps happening, it&apos;s on us, not you.
          </p>
          <Button onClick={() => this.setState({ hasError: false })} variant="outline" size="sm">
            Try again
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
