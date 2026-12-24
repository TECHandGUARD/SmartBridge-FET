export default function WorkspaceHeader({ title, description, actions = null, children = null }) {
  return (
    <header data-tour="dashboard-heading" className="mb-6 rounded-2xl border border-border bg-gradient-to-br from-primary/10 via-card to-card px-3 py-4 sm:px-5 sm:py-6">
      <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:flex-wrap sm:items-start">
        <div className="min-w-0">
          <h1 className="break-words font-playfair text-2xl font-bold leading-tight text-foreground sm:text-3xl">{title}</h1>
          <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-foreground/80">{description}</p>
        </div>
        {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:max-w-full [&>*]:whitespace-normal [&>*]:break-words">{actions}</div>}
      </div>
      {children && <div className="mt-4 border-t border-border pt-3">{children}</div>}
    </header>
  );
}
