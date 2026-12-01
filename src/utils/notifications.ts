import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { t } from "../i18n/i18n";
import type { Language } from "../i18n/i18n";
import AsyncStorage from "@react-native-async-storage/async-storage";

const CHANNEL_ID = "new-screenshots";
const KEY_LANGUAGE = "@settings:language";

async function getLanguage(): Promise<Language> {
    try {
        const stored = await AsyncStorage.getItem(KEY_LANGUAGE);
        if (stored === "tr" || stored === "en") return stored;
    } catch { }
    return "en";
}

export async function ensureNotificationPermission() {
    if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
            name: t(await getLanguage(), "notifications.channelName"),
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#2F80ED",
            enableLights: true,
            enableVibrate: true,
            showBadge: true,
        });
    }

    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === "granted") return true;

    if (existing.status === "denied" && !existing.canAskAgain) {
        return false;
    }

    const req = await Notifications.requestPermissionsAsync({
        ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
            allowProvisional: false,
        },
    });

    return req.status === "granted";
}

export async function notifyNewScreenshots(count: number) {
    const ok = await ensureNotificationPermission();
    if (!ok) return;

    const lang = await getLanguage();

    const title = t(lang, "notifications.newScreenshotTitle");
    const body = t(lang, "notifications.newScreenshotBody", { count });

    await Notifications.scheduleNotificationAsync({
        content: {
            title,
            body,
            sound: true,
            data: { screen: "pending" },
            ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
        },
        trigger: null,
    });
}