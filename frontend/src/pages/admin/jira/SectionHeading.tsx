export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
      {children}
    </h3>
  );
}
