import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Building2, ChevronRight, FileCheck2, MessageCircle, Phone, Star } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { getCurrentUser } from "@/lib/auth";
import { getAgentById, getAllAgents } from "@/lib/queries";
import { readStore } from "@/lib/store";
import { AgentReviews } from "./agent-reviews";

export async function generateStaticParams() {
  const agents = await getAllAgents();
  if (agents.length === 0) return [{ id: "__placeholder__" }];
  return agents.map((a) => ({ id: a.id }));
}

export async function generateMetadata({ params }: PageProps<"/moi-gioi/[id]">): Promise<Metadata> {
  const { id } = await params;
  const data = await getAgentById(id);
  if (!data) return { title: "Không tìm thấy môi giới" };
  return {
    title: `${data.agent.name} – Chuyên viên BĐS ${data.agent.company ?? ""}`,
    description: `Hồ sơ xác thực và danh sách ${data.listings.length} bất động sản đang phụ trách của ${data.agent.name}.`,
    alternates: { canonical: `/moi-gioi/${data.agent.id}` },
  };
}

export default function AgentProfilePage({ params }: PageProps<"/moi-gioi/[id]">) {
  return (
    <Suspense fallback={<div className="container-page py-10 h-96 animate-pulse rounded-3xl bg-surface-2" />}>
      <AgentProfileContent params={params} />
    </Suspense>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

async function AgentProfileContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, currentUser] = await Promise.all([getAgentById(id), getCurrentUser()]);
  if (!data) notFound();
  const { agent, listings } = data;
  const publishedReviews = (readStore().agentReviews ?? [])
    .filter((r) => r.agentId === agent.id && r.status === "published")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const avgRating =
    publishedReviews.length > 0
      ? publishedReviews.reduce((sum, r) => sum + r.rating, 0) / publishedReviews.length
      : null;

  return (
    <div className="container-page py-8">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">Trang chủ</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/moi-gioi" className="hover:text-foreground">Môi giới</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">{agent.name}</span>
      </nav>

      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-20 shrink-0 place-items-center rounded-3xl bg-brand-soft text-2xl font-bold text-brand-strong">
              {initials(agent.name)}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold sm:text-3xl">{agent.name}</h1>
                {agent.verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                    <BadgeCheck className="size-4" /> Đã xác thực
                  </span>
                )}
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-muted">
                <Building2 className="size-4" /> {agent.company ?? "Chuyên viên độc lập"} · Phản hồi {agent.responseRate}%
              </p>
              {agent.licenseNo && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-1 text-xs font-medium">
                  <FileCheck2 className="size-3.5 text-brand" /> Chứng chỉ hành nghề: {agent.licenseNo}
                </p>
              )}
              {avgRating !== null && (
                <a
                  href="#danh-gia"
                  className="ml-2 mt-2 inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-1 text-xs font-semibold text-foreground transition hover:bg-brand-soft hover:text-brand-strong"
                >
                  <Star aria-hidden className="size-3.5 fill-amber-400 text-amber-500" />
                  <span className="tabular-nums">{avgRating.toFixed(1)} / 5</span>
                  <span className="text-muted">({publishedReviews.length} đánh giá)</span>
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${agent.phone.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-strong"
            >
              <Phone className="size-4" /> Gọi {agent.phone}
            </a>
            <a
              href={`https://zalo.me/${agent.phone.replace(/\s/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-3 text-sm font-semibold hover:bg-surface-2"
            >
              <MessageCircle className="size-4" /> Nhắn Zalo
            </a>
          </div>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight">
          Bất động sản đang phụ trách ({listings.length})
        </h2>
        <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {listings.map((l, idx) => (
            <ListingCard key={l.id} listing={l} priority={idx === 0} compact className="h-full" />
          ))}
        </div>
      </section>

      <AgentReviews
        agentId={agent.id}
        agentName={agent.name}
        initialReviews={publishedReviews}
        currentUser={currentUser ? { id: currentUser.id, name: currentUser.name } : null}
      />
    </div>
  );
}
