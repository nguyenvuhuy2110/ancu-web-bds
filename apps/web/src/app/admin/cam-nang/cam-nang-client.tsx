"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Eye, ExternalLink, Pencil, Plus, Trash2, X } from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { adminDeleteArticleAction, adminSaveArticleAction } from "@/lib/admin-actions";
import { IMAGES } from "@/lib/data/images";
import { formatDate } from "@/lib/format";
import type { StoredArticle } from "@/lib/store";
import { cn, normalizeText, slugify } from "@/lib/utils";

const CATEGORIES = [
  "Pháp lý",
  "Pháp lý & Chiến lược",
  "Kinh nghiệm mua nhà",
  "Phân tích thị trường",
  "Tài chính & Vay vốn",
];

const FILTER_CATEGORY_GROUPS = [
  "Pháp lý",
  "Kinh nghiệm mua nhà",
  "Phân tích thị trường",
  "Tài chính & Vay vốn",
];

function getArticleCategoryTags(category: string): string[] {
  const tags = [category];
  const norm = normalizeText(category);
  if (norm.includes("phap ly") && !tags.includes("Pháp lý")) {
    tags.push("Pháp lý");
  }
  return tags;
}

const COVER_OPTIONS = [
  { label: "Tháp căn hộ", value: IMAGES.aptTower },
  { label: "Phòng khách căn hộ", value: IMAGES.aptLiving },
  { label: "Căn hộ ven biển", value: IMAGES.beachCondo },
  { label: "Phòng khách Panorama", value: IMAGES.panoramaLiving },
  { label: "Biệt thự Indochine", value: IMAGES.hanoiIndochine },
];

function sectionsToMarkdown(sections: { heading: string; body: string }[]): string {
  return sections.map((s) => `## ${s.heading}\n\n${s.body}`).join("\n\n");
}

function markdownToSections(markdown: string): { heading: string; body: string }[] {
  const blocks = markdown
    .split(/^##\s+/m)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length === 0) return [];

  return blocks.map((block, idx) => {
    const lines = block.split("\n");
    const first = lines[0]?.trim() ?? "";
    const rest = lines.slice(1).join("\n").trim();
    if (!rest && !markdown.trim().startsWith("##")) {
      return { heading: `Phần ${idx + 1}`, body: first };
    }
    return { heading: first || `Phần ${idx + 1}`, body: rest || first };
  });
}

interface ArticleFormState {
  originalSlug?: string;
  slug: string;
  title: string;
  category: string;
  author: string;
  readMinutes: string;
  publishedAt: string;
  coverImage: string;
  excerpt: string;
  status: "published" | "draft";
  markdown: string;
}

export function CamNangClient({
  articles,
  defaultAuthor,
}: {
  articles: StoredArticle[];
  defaultAuthor: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState<ArticleFormState | null>(null);
  const [editorTab, setEditorTab] = useState<"write" | "preview">("write");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const previewSections = useMemo(
    () => (form ? markdownToSections(form.markdown) : []),
    [form],
  );

  const editorCategories = useMemo(
    () => Array.from(new Set([...CATEGORIES, ...articles.map((a) => a.category)])),
    [articles],
  );

  const categoryFilterOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    const seen = new Set<string>();
    for (const group of FILTER_CATEGORY_GROUPS) {
      if (articles.some((a) => getArticleCategoryTags(a.category).includes(group))) {
        seen.add(group);
        opts.push({ value: group, label: group });
      }
    }
    for (const a of articles) {
      const tags = getArticleCategoryTags(a.category);
      if (!tags.some((t) => seen.has(t))) {
        seen.add(a.category);
        opts.push({ value: a.category, label: a.category });
      }
    }
    return opts;
  }, [articles]);

  function openNew() {
    setEditorTab("write");
    setForm({
      slug: "",
      title: "",
      category: CATEGORIES[0],
      author: defaultAuthor,
      readMinutes: "5",
      publishedAt: new Date().toISOString().slice(0, 10),
      coverImage: IMAGES.aptLiving,
      excerpt: "",
      status: "draft",
      markdown:
        "## 1. Bối cảnh pháp lý & thị trường\n\nNhập nội dung chi tiết bài viết tại đây...\n\n## 2. Lưu ý dành cho người mua nhà\n\nThêm các bước kiểm tra thực tế và gợi ý sử dụng công cụ AnCư.",
    });
  }

  function openEdit(a: StoredArticle) {
    setEditorTab("write");
    setForm({
      originalSlug: a.slug,
      slug: a.slug,
      title: a.title,
      category: a.category,
      author: a.author,
      readMinutes: String(a.readMinutes),
      publishedAt: a.publishedAt,
      coverImage: a.coverImage,
      excerpt: a.excerpt,
      status: a.status === "draft" ? "draft" : "published",
      markdown: sectionsToMarkdown(a.sections),
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setNotice(null);

    startTransition(async () => {
      try {
        const res = await adminSaveArticleAction({
          originalSlug: form.originalSlug,
          slug: form.slug || slugify(form.title),
          title: form.title,
          category: form.category,
          author: form.author,
          readMinutes: Math.max(1, Number(form.readMinutes) || 5),
          publishedAt: form.publishedAt,
          coverImage: form.coverImage,
          excerpt: form.excerpt,
          status: form.status,
          sections: markdownToSections(form.markdown),
        });
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể lưu bài viết." });
          return;
        }
        setForm(null);
        setNotice({
          tone: "success",
          message: `Đã lưu bài viết "${form.title}" (${form.status === "published" ? "Xuất bản" : "Nháp"}).`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không thể lưu bài viết." });
      }
    });
  }

  function handleTogglePublish(a: StoredArticle) {
    const nextStatus = (a.status ?? "published") === "published" ? "draft" : "published";
    setNotice(null);
    startTransition(async () => {
      const res = await adminSaveArticleAction({
        ...a,
        originalSlug: a.slug,
        status: nextStatus,
      });
      if (res.ok) {
        setNotice({
          tone: "success",
          message: `Đã chuyển bài "${a.title}" sang ${nextStatus === "published" ? "Xuất bản" : "Nháp"}.`,
        });
        router.refresh();
      }
    });
  }

  function handleDelete(a: StoredArticle) {
    if (!window.confirm(`Xoá bài cẩm nang "${a.title}"?`)) return;
    setNotice(null);
    startTransition(async () => {
      const res = await adminDeleteArticleAction(a.slug);
      if (!res.ok) {
        setNotice({ tone: "error", message: res.error ?? "Xoá bài viết thất bại." });
        return;
      }
      setNotice({ tone: "success", message: `Đã xoá bài viết "${a.title}".` });
      router.refresh();
    });
  }

  const columns: DataTableColumn<StoredArticle>[] = [
    {
      key: "title",
      header: "Bài viết",
      sortValue: (a) => a.title,
      csvHeader: "Tiêu đề",
      csvValue: (a) => a.title,
      render: (a) => (
        <div className="flex min-w-[180px] max-w-[260px] items-center gap-2.5 xl:max-w-[330px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={a.coverImage}
            alt={a.title}
            className="size-10 shrink-0 rounded-xl border border-border object-cover"
          />
          <div className="min-w-0">
            <p className="truncate font-semibold" title={a.title}>
              {a.title}
            </p>
            <p className="truncate text-xs text-muted" title={a.excerpt}>
              {a.excerpt}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Chuyên mục",
      sortValue: (a) => a.category,
      csvValue: (a) => a.category,
      render: (a) => (
        <div className="max-w-[170px] space-y-0.5">
          <StatusBadge tone="brand">{a.category}</StatusBadge>
          <p className="text-[11px] whitespace-nowrap text-muted">{a.readMinutes} phút đọc</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      sortValue: (a) => a.status ?? "published",
      csvValue: (a) => ((a.status ?? "published") === "published" ? "Xuất bản" : "Nháp"),
      render: (a) => {
        const isPub = (a.status ?? "published") === "published";
        return (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleTogglePublish(a)}
            title="Nhấn để đổi Nháp / Xuất bản"
            className="cursor-pointer disabled:opacity-50"
          >
            <StatusBadge tone={isPub ? "success" : "warn"}>
              {isPub ? "Đã xuất bản" : "Bản nháp"}
            </StatusBadge>
          </button>
        );
      },
    },
    {
      key: "meta",
      header: "Tác giả & Ngày",
      sortValue: (a) => a.publishedAt,
      csvValue: (a) => `${a.author} (${a.publishedAt})`,
      render: (a) => (
        <div className="max-w-[150px] text-xs">
          <p className="truncate font-semibold" title={a.author}>
            {a.author}
          </p>
          <p className="whitespace-nowrap text-muted">{formatDate(a.publishedAt)}</p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (a) => (
        <div className="flex justify-end gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => openEdit(a)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold hover:bg-surface-2"
          >
            <Pencil className="size-3.5 shrink-0 text-brand" /> Soạn thảo
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleDelete(a)}
            title="Xoá bài viết"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-danger hover:bg-danger/10 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" />
          </button>
          <Link
            href={`/cam-nang/${a.slug}`}
            target="_blank"
            title="Xem trang công khai"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-muted hover:bg-surface-2 hover:text-brand"
          >
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      ),
    },
  ];

  const filters: DataTableFilter<StoredArticle>[] = [
    {
      key: "status",
      label: "Trạng thái",
      getValue: (a) => a.status ?? "published",
      options: [
        { value: "published", label: "Đã xuất bản" },
        { value: "draft", label: "Bản nháp" },
      ],
    },
    {
      key: "category",
      label: "Chuyên mục",
      getValue: (a) => getArticleCategoryTags(a.category),
      options: categoryFilterOptions,
    },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      <DataTable
        data={articles}
        getRowId={(a) => a.slug}
        columns={columns}
        filters={filters}
        searchPlaceholder="Tìm theo tiêu đề, tác giả hoặc mô tả SEO…"
        searchValue={(a) => `${a.title} ${a.author} ${a.category} ${a.excerpt}`}
        csvFilename="cam-nang-cms.csv"
        toolbarExtra={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            <Plus className="size-4" /> Viết bài mới
          </button>
        }
      />

      {/* Markdown CMS Editor Modal */}
      {form && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setForm(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2">
                <BookOpen className="size-5 text-brand" />
                <div>
                  <h2 className="text-base font-bold">
                    {form.originalSlug ? "Chỉnh sửa bài cẩm nang" : "Soạn bài viết Cẩm nang mới"}
                  </h2>
                  <p className="text-xs text-muted">
                    Dùng tiêu đề <code>## Tên mục</code> trong Markdown để phân đoạn bài viết.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="Đóng trình soạn thảo"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-muted">Tiêu đề bài viết *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setForm({
                      ...form,
                      title: nextTitle,
                      slug: form.originalSlug ? form.slug : slugify(nextTitle),
                    });
                  }}
                  placeholder="Nhập tiêu đề chuẩn SEO…"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Đường dẫn (Slug)</label>
                <input
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="tu-dong-tao-tu-tieu-de"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Chuyên mục</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                >
                  {editorCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Tác giả</label>
                <input
                  value={form.author}
                  onChange={(e) => setForm({ ...form, author: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted">Ngày xuất bản</label>
                  <input
                    type="date"
                    value={form.publishedAt}
                    onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted">Thời gian đọc (phút)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={form.readMinutes}
                    onChange={(e) => setForm({ ...form, readMinutes: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Ảnh bìa</label>
                <select
                  value={form.coverImage}
                  onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                >
                  {COVER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Trạng thái phát hành</label>
                <div className="mt-1 flex gap-2">
                  {(["published", "draft"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setForm({ ...form, status: st })}
                      className={cn(
                        "h-10 flex-1 rounded-xl border text-xs font-semibold transition",
                        form.status === st
                          ? "border-brand bg-brand text-white"
                          : "border-border bg-surface-2/60 text-muted",
                      )}
                    >
                      {st === "published" ? "Xuất bản công khai" : "Lưu bản nháp"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-muted">
                    Mô tả ngắn &amp; SEO Meta Description
                  </label>
                  <span className="text-[11px] text-muted">{form.excerpt.length}/160 ký tự</span>
                </div>
                <textarea
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                  placeholder="Tóm tắt bài viết hiển thị trên thẻ bài và Google Search…"
                  className="mt-1 w-full rounded-xl border border-border bg-surface p-3 text-xs"
                />
              </div>

              {/* Markdown Editor / Live Preview */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted">Nội dung bài viết (Markdown)</label>
                  <div className="flex rounded-lg border border-border bg-surface-2/60 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setEditorTab("write")}
                      className={cn(
                        "rounded-md px-3 py-1 font-semibold",
                        editorTab === "write" ? "bg-surface text-foreground shadow-xs" : "text-muted",
                      )}
                    >
                      Soạn Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorTab("preview")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-3 py-1 font-semibold",
                        editorTab === "preview" ? "bg-surface text-foreground shadow-xs" : "text-muted",
                      )}
                    >
                      <Eye className="size-3" /> Xem trước
                    </button>
                  </div>
                </div>

                {editorTab === "write" ? (
                  <textarea
                    rows={10}
                    value={form.markdown}
                    onChange={(e) => setForm({ ...form, markdown: e.target.value })}
                    className="mt-2 w-full rounded-xl border border-border bg-surface p-3.5 font-mono text-xs leading-relaxed outline-none focus:border-brand"
                  />
                ) : (
                  <div className="mt-2 min-h-[240px] space-y-4 rounded-xl border border-border bg-surface-2/40 p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-brand">
                      {form.category} · {form.readMinutes} phút đọc
                    </p>
                    <h3 className="text-lg font-bold">{form.title || "Chưa có tiêu đề"}</h3>
                    <p className="text-xs italic text-muted">{form.excerpt}</p>
                    {previewSections.map((sec, idx) => (
                      <div key={idx} className="space-y-1">
                        <h4 className="text-sm font-bold">{sec.heading}</h4>
                        <p className="whitespace-pre-line text-xs leading-relaxed text-foreground/85">
                          {sec.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border bg-surface-2/40 px-6 py-4">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="h-9 rounded-xl border border-border bg-surface px-4 text-xs font-semibold hover:bg-surface-2"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="h-9 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
              >
                {isPending ? "Đang lưu…" : "Lưu bài viết"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
