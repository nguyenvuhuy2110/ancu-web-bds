import { getCurrentUser } from "@/lib/auth";
import { readStore } from "@/lib/store";
import { MaintenanceOverlay } from "./maintenance-overlay";

export async function MaintenanceGate() {
  const user = await getCurrentUser();
  const store = readStore();

  if (!store.settings.maintenanceMode) {
    return null;
  }

  return (
    <MaintenanceOverlay
      isAdmin={user?.role === "admin"}
      hotline={store.settings.hotline}
      supportEmail={store.settings.supportEmail}
    />
  );
}
