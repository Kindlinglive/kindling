export function ComingSoon({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-dashed border-border p-10 text-center">
      <h1 className="font-serif text-2xl font-semibold text-fg">{title}</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{blurb}</p>
      <span className="mt-4 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
        Coming soon
      </span>
    </div>
  );
}
