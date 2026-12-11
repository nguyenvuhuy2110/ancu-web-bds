import { NextResponse } from "next/server";
import { formatListingPrice } from "@/lib/format";
import { searchListings } from "@/lib/queries";
import type { PropertyType, TransactionType } from "@/lib/types";

/** Open REST API cho đối tác & ứng dụng bên thứ ba truy vấn tin bất động sản */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? undefined;
  const city = searchParams.get("city") ?? undefined;
  const district = searchParams.get("district") ?? undefined;
  const transaction = (searchParams.get("transaction") ?? undefined) as TransactionType | undefined;
  const propertyType = (searchParams.get("propertyType") ?? undefined) as PropertyType | undefined;
  const maxPrice = searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : undefined;
  const bedrooms = searchParams.get("bedrooms") ? Number(searchParams.get("bedrooms")) : undefined;
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 20)));

  const { items, total, interpreted } = await searchListings({
    q,
    city,
    district,
    transaction,
    propertyType,
    maxPrice,
    bedrooms,
  });

  return NextResponse.json({
    total,
    interpreted,
    items: items.slice(0, limit).map((l) => ({
      id: l.id,
      slug: l.slug,
      url: `/bat-dong-san/${l.slug}`,
      title: l.title,
      transaction: l.transaction,
      propertyType: l.propertyType,
      price: l.price,
      priceFormatted: formatListingPrice(l),
      areaM2: l.area,
      bedrooms: l.bedrooms,
      bathrooms: l.bathrooms,
      legal: l.legal,
      ward: l.ward,
      district: l.district,
      city: l.city,
      coordinates: { lat: l.lat, lng: l.lng },
      verified: l.verified,
      has3dTour: l.has3dTour,
      hasVideoTour: Boolean(l.videoUrl),
    })),
  });
}
