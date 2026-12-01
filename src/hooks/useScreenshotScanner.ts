import { useCallback, useEffect, useRef } from "react";
import { AppState, AppStateStatus, Platform } from "react-native";
import * as MediaLibrary from "expo-media-library";

import { usePending } from "../store/pending";
import { useScreenshots } from "../store/screenshots";
import { useAppSettings } from "../store/appSettings";
import { ensureNotificationPermission, notifyNewScreenshots } from "../utils/notifications";
import { markIosSeen, scanForNewScreenshots } from "../services/screenshotScanner";
import { detectUpcomingDate } from "../utils/detectDate";

let iosLaunchScanDone = false;

export function useScreenshotScanner() {
    const { settings } = useAppSettings();
    const { pending, addPending, lastScanTime, setLastScanTime } = usePending();
    const { screenshots, saveScreenshotLocally } = useScreenshots();

    const scanningRef = useRef(false);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const mediaSubRef = useRef<MediaLibrary.Subscription | null>(null);
    const appStateRef = useRef<AppStateStatus>(AppState.currentState);

    const pendingRef = useRef(pending);
    const screenshotsRef = useRef(screenshots);
    const lastScanTimeRef = useRef(lastScanTime);
    const settingsRef = useRef(settings);

    useEffect(() => { pendingRef.current = pending; }, [pending]);
    useEffect(() => { screenshotsRef.current = screenshots; }, [screenshots]);
    useEffect(() => { lastScanTimeRef.current = lastScanTime; }, [lastScanTime]);
    useEffect(() => { settingsRef.current = settings; }, [settings]);

    const scanNow = useCallback(async (sendNotification = false) => {
        if (scanningRef.current) return { added: 0 };
        scanningRef.current = true;

        try {
            const existingIds = new Set<string>([
                ...pendingRef.current.map((p) => p.id),
                ...screenshotsRef.current.map((s) => s.id),
            ]);

            const lastMs = lastScanTimeRef.current;
            const res = await scanForNewScreenshots({ lastScanTimeMs: lastMs, existingIds });

            if (lastMs === 0 && Platform.OS !== "ios") {
                if (res.newestTimeMs > 0) setLastScanTime(res.newestTimeMs);
                return { added: 0 };
            }

            for (const item of res.items) {
                addPending(item);
                if (settingsRef.current.autoSaveEnabled) {
                    void saveScreenshotLocally(item.id);
                }
            }
            await markIosSeen(res.items.map((item) => item.id));
            if (res.newestTimeMs > lastMs) setLastScanTime(res.newestTimeMs);

            if (res.added > 0 && sendNotification) {
                const ok = await ensureNotificationPermission();
                if (ok) await notifyNewScreenshots(res.added);
            }

            return {
                added: res.added,
                categories: res.items.map((item) => item.categoryKey),
                dated: res.items.filter((item) => detectUpcomingDate(item.text, { createdAt: item.createdAt }))
                    .length,
            };
        } catch {
            return { added: 0 };
        } finally {
            scanningRef.current = false;
        }
    }, [addPending, setLastScanTime]);

    // iOS'ta arka plan taramasi yok: acilista bir kez tara
    const { hydrated: screenshotsReady } = useScreenshots();
    useEffect(() => {
        if (Platform.OS !== "ios" || iosLaunchScanDone || !screenshotsReady || !settings.autoScanEnabled) return;
        const timer = setTimeout(() => {
            iosLaunchScanDone = true;
            void scanNow(false);
        }, 1500);
        return () => clearTimeout(timer);
    }, [screenshotsReady, settings.autoScanEnabled, scanNow]);

    // AppState takip et
    useEffect(() => {
        const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
            // Arka plandan foreground'a gelince tara (bildirim gönderme, kullanıcı zaten içeride)
            if (appStateRef.current.match(/inactive|background/) && next === "active") {
                if (settingsRef.current.autoScanEnabled) void scanNow(false);
            }
            appStateRef.current = next;
        });
        return () => sub.remove();
    }, [scanNow]);

    // Foreground interval — bildirim gönderme, kullanıcı uygulamada
    useEffect(() => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        if (!settings.autoScanEnabled) return;

        const intervalMs = settings.scanIntervalSec * 1000;
        intervalRef.current = setInterval(() => void scanNow(false), intervalMs);

        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [settings.autoScanEnabled, settings.scanIntervalSec, scanNow]);

    // MediaLibrary listener — geçici olarak devre dışı (crash debug)
    useEffect(() => {
        return () => {};
    }, [settings.autoScanEnabled, scanNow]);

    return { scanNow: () => scanNow(false) };
}