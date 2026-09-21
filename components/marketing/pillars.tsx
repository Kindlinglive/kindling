const PILLARS = [
  {
    title: "Skillsets",
    description: "Learn a tiny new skill together, from opposite sides of the world.",
    emoji: "🎯",
  },
  {
    title: "Sensory Swaps",
    description: "Trade what you're tasting, hearing, or seeing right now.",
    emoji: "🌿",
  },
  {
    title: "Perspective Games",
    description: "Short prompts that surface how you each actually see things.",
    emoji: "🔭",
  },
  {
    title: "Playful Debates",
    description: "Low-stakes arguments about nothing that matter a lot.",
    emoji: "💬",
  },
];

export function Pillars() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
      <h2 className="text-center font-serif text-3xl font-semibold text-fg sm:text-4xl">
        Four kinds of Micro-Expeditions
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
        Small, daily rituals designed for two (or three) people who aren&apos;t in the same room.
      </p>
      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PILLARS.map((pillar) => (
          <div
            key={pillar.title}
            className="rounded-2xl border border-border bg-surface p-6 text-center shadow-sm"
          >
            <div className="text-3xl">{pillar.emoji}</div>
            <h3 className="mt-3 font-serif text-lg font-semibold text-fg">{pillar.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{pillar.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
