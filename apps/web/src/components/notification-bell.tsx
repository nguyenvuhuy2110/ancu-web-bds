import { getUserNotifications } from "@/lib/account-queries";
import { getCurrentUser } from "@/lib/auth";
import { NotificationBellClient } from "./notification-bell-client";

export async function NotificationBell() {
  const user = await getCurrentUser();
  if (!user) return null;

  const notifications = await getUserNotifications(user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationBellClient
      notifications={notifications.slice(0, 6)}
      unreadCount={unreadCount}
    />
  );
}
