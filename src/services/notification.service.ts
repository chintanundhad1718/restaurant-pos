import { getSampleNotifications } from "@/data/notifications";
import type { AppNotification } from "@/types/restaurant";
import { isApiEnabled, sampleDelay } from "./api-client";
import { orderService } from "./order.service";

/** Notifications of the branch. In API mode the read state is saved per staff member. */
export const notificationService = {
  list(branchId?: string): Promise<AppNotification[]> {
    if (isApiEnabled) return orderService.notifications(branchId);
    return sampleDelay(getSampleNotifications());
  },
  markRead(id: string): Promise<void> {
    return isApiEnabled ? orderService.readNotification(id) : Promise.resolve();
  },
  markAllRead(branchId?: string): Promise<void> {
    return isApiEnabled ? orderService.readAllNotifications(branchId) : Promise.resolve();
  },
};
