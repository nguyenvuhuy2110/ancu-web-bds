export default function ToolsLoading() {
  return (
    <div className="container-page py-10" aria-busy="true" aria-label="Đang tải bộ công cụ thông minh">
      <div className="max-w-3xl space-y-3">
        <div className="h-4 w-40 animate-pulse rounded-full bg-surface-2" />
        <div className="h-10 w-[30rem] max-w-full animate-pulse rounded-xl bg-surface-2" />
        <div className="h-5 w-full animate-pulse rounded-lg bg-surface-2" />
      </div>

      {/* Thanh 4 tab công cụ */}
      <div className="mt-8 inline-flex flex-wrap gap-2 rounded-2xl border border-border bg-surface p-1.5 shadow-card">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-10 w-44 animate-pulse rounded-xl bg-surface-2" />
        ))}
      </div>

      {/* Khung công cụ 2 cột */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="h-6 w-56 animate-pulse rounded-lg bg-surface-2" />
          <div className="h-32 animate-pulse rounded-2xl bg-surface-2" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-11 animate-pulse rounded-xl bg-surface-2" />
            <div className="h-11 animate-pulse rounded-xl bg-surface-2" />
          </div>
          <div className="h-11 w-48 animate-pulse rounded-full bg-surface-2" />
        </div>

        <div className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="h-6 w-48 animate-pulse rounded-lg bg-surface-2" />
          <div className="h-24 animate-pulse rounded-2xl bg-surface-2" />
          <div className="space-y-2.5">
            <div className="h-10 animate-pulse rounded-xl bg-surface-2" />
            <div className="h-10 animate-pulse rounded-xl bg-surface-2" />
            <div className="h-10 animate-pulse rounded-xl bg-surface-2" />
          </div>
        </div>
      </div>
    </div>
  );
}
