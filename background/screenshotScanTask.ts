import * as BackgroundFetch from "expo-background-fetch";
import * as TaskManager from "expo-task-manager";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { ensureNotificationPermission, notifyNewScreenshots } from "../utils/notifications";
import { scanForNewScreenshots } from "../services/screenshotScanner";
import type { ScreenshotItem } from "../data/mockScreenshots";

export const TASK_NAME = "screenshot-scan-task";

const KEY_SEEN_SCREENSHOT_IDS = "@scanner:seen_screenshot_ids_v1";
const KEY_PENDING = "pending:v1";
const KEY_SCREENSHOTS = "screenshots:v1";
const KEY_APP_SETTINGS = "@settings:app";

type PendingStorageShape = {
    pending: ScreenshotItem[];
    lastScanTime: number;
};

function safeParse<T>(raw: string | null): T | null {
    if (!raw) return null;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

function toArray<T>(v: any): T[] {
    return Array.isArray(v) ? (v.filter(Boolean) as T[]) : [];
}

async function loadSeenIds(): Promise<string[]> {
    const raw = await AsyncStorage.getItem(KEY_SEEN_SCREENSHOT_IDS);
    const parsed = safeParse<any>(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
}

async function saveSeenIds(ids: string[]) {
    const trimmed = ids.slice(0, 300);
    await AsyncStorage.setItem(KEY_SEEN_SCREENSHOT_IDS, JSON.stringify(trimmed));
}

async function runScanOnceCore() {
    const settings = safeParse<any>(await AsyncStorage.getItem(KEY_APP_SETTINGS));
    const autoScanEnabled = !!settings?.autoScanEnabled;

    if (!autoScanEnabled) return { ok: true, reason: "autoScanDisabled", added: 0 };

    const notificationsEnabled = !!settings?.notificationsEnabled;
    const notifyOnNewScreenshotsSetting = !!settings?.notifyOnNewScreenshots;

    const pendingStore = safeParse<PendingStorageShape>(await AsyncStorage.getItem(KEY_PENDING));
    const pending = toArray<ScreenshotItem>(pendingStore?.pending);
    const lastScanTimeMs = typeof pendingStore?.lastScanTime === "number" ? pendingStore.lastScanTime : 0;

    const screenshots = safeParse<ScreenshotItem[]>(await AsyncStorage.getItem(KEY_SCREENSHOTS)) ?? [];
    const screenshotsArr = toArray<ScreenshotItem>(screenshots);

    const existingIds = new Set<string>([...pending.map((p) => p.id), ...screenshotsArr.map((s) => s.id)]);

    const res = await scanForNewScreenshots({ lastScanTimeMs, existingIds });

    const seen = await loadSeenIds();
    const seenSet = new Set(seen);

    let items = res.items;
    let newestTimeMs = res.newestTimeMs;

    if (res.added === 0) {
        const resAll = await scanForNewScreenshots({ lastScanTimeMs: 0, existingIds });

        newestTimeMs = Math.max(newestTimeMs, resAll.newestTimeMs);

        items = resAll.items.filter((it) => !seenSet.has(it.id) && !existingIds.has(it.id));
    }

    if (items.length > 0) {
        const nextSeen = [...items.map((x) => x.id), ...seen].filter((x, i, arr) => arr.indexOf(x) === i);
        await saveSeenIds(nextSeen);
    }

    const nextLastScanTimeMs = newestTimeMs > lastScanTimeMs ? newestTimeMs : lastScanTimeMs;

    if (lastScanTimeMs === 0 && items.length === 0) {
        await AsyncStorage.setItem(KEY_PENDING, JSON.stringify({ pending, lastScanTime: nextLastScanTimeMs }));
        return { ok: true, reason: "firstRunReferenceSet", added: 0 };
    }

    if (items.length > 0) {
        const nextPending = [...items, ...pending];
        await AsyncStorage.setItem(KEY_PENDING, JSON.stringify({ pending: nextPending, lastScanTime: nextLastScanTimeMs }));

        if (notificationsEnabled && notifyOnNewScreenshotsSetting) {
            const ok = await ensureNotificationPermission();
            if (ok) await notifyNewScreenshots(items.length);
        }

        return { ok: true, reason: "newData", added: items.length };
    }

    if (nextLastScanTimeMs !== lastScanTimeMs) {
        await AsyncStorage.setItem(KEY_PENDING, JSON.stringify({ pending, lastScanTime: nextLastScanTimeMs }));
    }

    return { ok: true, reason: "noData", added: 0 };
}

TaskManager.defineTask(TASK_NAME, async () => {
    try {
        const res = await runScanOnceCore();
        return res.added > 0
            ? BackgroundFetch.BackgroundFetchResult.NewData
            : BackgroundFetch.BackgroundFetchResult.NoData;
    } catch {
        return BackgroundFetch.BackgroundFetchResult.Failed;
    }
});

export async function registerScreenshotScanTask() {
    if (Platform.OS === "ios") return false;

    const status = await BackgroundFetch.getStatusAsync();
    if (status !== BackgroundFetch.BackgroundFetchStatus.Available) return false;

    const tasks = await TaskManager.getRegisteredTasksAsync();
    if (tasks.some((t) => t.taskName === TASK_NAME)) return true;

    await BackgroundFetch.registerTaskAsync(TASK_NAME, {
        minimumInterval: 15 * 60,
        stopOnTerminate: false,
        startOnBoot: true,
    });

    return true;
}

export async function unregisterScreenshotScanTask() {
    try {
        await BackgroundFetch.unregisterTaskAsync(TASK_NAME);
    } catch {
        // ignore
    }
}