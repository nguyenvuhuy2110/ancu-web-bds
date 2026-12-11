export default function SearchLoading() {
  return (
    <div className="container-page py-6" aria-busy="true" aria-label="Đang tải kết quả tìm kiếm">
      <div className="space-y-5">
        {/* Thanh tìm kiếm AI */}
        <div className="h-12 max-w-3xl animate-pulse rounded-full bg-surface-2" />

        {/* Bộ lọc ngang */}
        <div className="flex flex-wrap gap-2">
          <div className="h-10 w-44 animate-pulse rounded-full bg-surface-2" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-10 w-28 animate-pulse rounded-full bg-surface-2" />
          ))}
          <div className="ml-auto h-10 w-32 animate-pulse rounded-full bg-surface-2" />
        </div>

        {/* Tiêu đề + số kết quả */}
        <div className="flex items-center justify-between gap-4">
          <div className="h-7 w-64 animate-pulse rounded-xl bg-surface-2" />
          <div className="h-5 w-40 animate-pulse rounded-lg bg-surface-2" />
        </div>

        {/* Lưới thẻ tin + Bản đồ */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-6">
          <div className="grid gap-5 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card"
              >
                <div className="aspect-[4/3] animate-pulse bg-surface-2" />
                <div className="space-y-2.5 p-4">
                  <div className="h-5 w-28 animate-pulse rounded-lg bg-surface-2" />
                  <div className="h-4 w-full animate-pulse rounded-lg bg-surface-2" />
                  <div className="h-4 w-2/3 animate-pulse rounded-lg bg-surface-2" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden h-[calc(100dvh-10rem)] animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-2 lg:block" />
        </div>
      </div>
    </div>
  );
}
