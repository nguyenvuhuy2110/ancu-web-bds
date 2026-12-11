import { getAnnouncementBanner } from "@/lib/account-queries";
import { LocalizedAnnouncementBar } from "./home-bilingual-copy";

export async function AnnouncementBar() {
  const message = await getAnnouncementBanner();
  if (!message) return null;
  return (
    <div className="relative z-50">
      <LocalizedAnnouncementBar message={message} />
    </div>
  );
}
