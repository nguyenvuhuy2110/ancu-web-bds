export default function MarketLoading() {
  return (
    <div className="container-page py-10" aria-busy="true" aria-label="Đang tải báo cáo thị trường">
      <div className="max-w-3xl space-y-3">
        <div className="h-4 w-44 animate-pulse rounded-full bg-surface-2" />
        <div className="h-10 w-96 max-w-full animate-pulse rounded-xl bg-surface-2" />
        <div className="h-5 w-full animate-pulse rounded-lg bg-surface-2" />
      </div>

      {/* 3 thẻ KPI thành phố */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-24 animate-pulse rounded-lg bg-surface-2" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-surface-2" />
            </div>
            <div className="h-8 w-36 animate-pulse rounded-lg bg-surface-2" />
            <div className="h-3.5 w-48 animate-pulse rounded-lg bg-surface-2" />
          </div>
        ))}
      </div>

      {/* Biểu đồ xu hướng */}
      <div className="mt-8 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="h-6 w-72 animate-pulse rounded-lg bg-surface-2" />
          <div className="flex gap-3">
            <div className="h-4 w-28 animate-pulse rounded-lg bg-surface-2" />
            <div className="h-4 w-28 animate-pulse rounded-lg bg-surface-2" />
          </div>
        </div>
        <div className="mt-6 h-64 animate-pulse rounded-2xl bg-surface-2" />
      </div>

      {/* Bảng & Bản đồ mức giá */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[1.25fr_0.9fr]">
        <div className="h-80 animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-2" />
        <div className="h-80 animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-2" />
      </div>
    </div>
  );
}
