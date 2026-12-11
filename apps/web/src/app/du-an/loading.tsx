export default function ProjectsLoading() {
  return (
    <div className="container-page py-10" aria-busy="true" aria-label="Đang tải danh sách dự án">
      <div className="max-w-2xl space-y-3">
        <div className="h-4 w-32 animate-pulse rounded-full bg-surface-2" />
        <div className="h-10 w-80 max-w-full animate-pulse rounded-xl bg-surface-2" />
        <div className="h-5 w-full animate-pulse rounded-lg bg-surface-2" />
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card"
          >
            <div className="aspect-[16/9] animate-pulse bg-surface-2" />
            <div className="space-y-3 p-6">
              <div className="flex justify-between">
                <div className="h-4 w-32 animate-pulse rounded-lg bg-surface-2" />
                <div className="h-4 w-24 animate-pulse rounded-lg bg-surface-2" />
              </div>
              <div className="h-6 w-3/4 animate-pulse rounded-lg bg-surface-2" />
              <div className="h-4 w-2/3 animate-pulse rounded-lg bg-surface-2" />
              <div className="space-y-2 border-t border-border pt-4">
                <div className="h-4 w-full animate-pulse rounded-lg bg-surface-2" />
                <div className="h-4 w-5/6 animate-pulse rounded-lg bg-surface-2" />
              </div>
              <div className="flex items-center justify-between border-t border-border pt-4">
                <div className="h-6 w-36 animate-pulse rounded-lg bg-surface-2" />
                <div className="h-10 w-28 animate-pulse rounded-full bg-surface-2" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
