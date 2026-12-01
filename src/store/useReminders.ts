import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
import { useFolders } from "./folders";
import { useTranslation } from "../i18n/useTranslation";
import { useReminderStore, UNLIMITED, type ReminderItem, FREE_QUOTA } from "./reminderStore";

// ─── İzin talebi ─────────────────────────────────────────────────────────────

async function ensureAndroidChannel() {
    if (Platform.OS !== "android") return;
    await Notifications.setNotificationChannelAsync("reminders", {
        name: "Snapzia Reminders",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
    });
}

export async function requestNotificationPermission(): Promise<boolean> {
    if (!Device.isDevice) return false;

    // Kanal her zaman oluşturulmalı (izin daha önce verilmiş olsa bile)
    await ensureAndroidChannel();

    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === "granted") return true;

    // Kalıcı reddedilmişse (iOS'ta özellikle önemli) tekrar sormaya çalışma
    if (existing.status === "denied" && !existing.canAskAgain) {
        return false;
    }

    const { status } = await Notifications.requestPermissionsAsync();
    return status === "granted";
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useReminders() {
    const {
        reminders,
        quota,
        addReminder,
        removeReminder,
        markCompleted,
        decrementQuota,
        incrementQuota,
        setQuotaUnlimited,
        getRemindersForScreenshot,
    } = useReminderStore();

    const { secretHiddenIds } = useFolders();
    const { t } = useTranslation();

    const isPremium = quota === UNLIMITED;
    const hasQuota = isPremium || quota > 0;

    const createReminder = async (params: {
        screenshotId: string;
        screenshotUri: string;
        title: string;
        dueDate: Date;
    }): Promise<{ success: boolean; error?: string; detail?: string }> => {
        if (!hasQuota) return { success: false, error: "no_quota" };

        const granted = await requestNotificationPermission();
        if (!granted) return { success: false, error: "permission_denied" };

        try {
            const notificationId = await Notifications.scheduleNotificationAsync({
                content: {
                    title: "📸 Snapzia",
                    // Gizli klasördeki görüntünün başlığı kilit ekranında görünmesin
                    body: secretHiddenIds.has(params.screenshotId) ? t("reminders.bannerLabel") : params.title,
                    data: { screenshotId: params.screenshotId },
                    ...(Platform.OS === "android" && { channelId: "reminders" }),
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    date: params.dueDate,
                    ...(Platform.OS === "android" && { channelId: "reminders" }),
                },
            });

            const item: ReminderItem = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                screenshotId: params.screenshotId,
                screenshotUri: params.screenshotUri,
                title: params.title,
                dueDate: params.dueDate.getTime(),
                notificationId,
                createdAt: Date.now(),
            };

            addReminder(item);
            decrementQuota();
            return { success: true };
        } catch (e) {
            console.warn("[reminder] schedule failed:", e);
            return { success: false, error: "schedule_failed", detail: String(e) };
        }
    };

    const cancelReminder = async (reminderId: string): Promise<void> => {
        const found = reminders.find((r: ReminderItem) => r.id === reminderId);
        if (!found) return;
        try {
            await Notifications.cancelScheduledNotificationAsync(found.notificationId);
        } catch {
            // zaten tetiklenmiş olabilir
        }
        // Silmek yerine geçmişe taşı
        markCompleted(reminderId);
    };

    return {
        reminders,
        quota,
        isPremium,
        hasQuota,
        createReminder,
        cancelReminder,
        removeReminder,
        incrementQuota,
        setQuotaUnlimited,
        getRemindersForScreenshot,
        markCompleted,
    };
}