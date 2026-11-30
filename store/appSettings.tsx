import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

export type ScanIntervalSec = 15 | 30 | 60 | 300 | 1800 | 3600;

export type AppSettingsState = {
    autoScanEnabled: boolean;
    scanIntervalSec: ScanIntervalSec;
    swipeTabsEnabled: boolean;
    autoSaveEnabled: boolean;
};

const DEFAULT_SETTINGS: AppSettingsState = {
    autoScanEnabled: Platform.OS === "android",
    scanIntervalSec: 15,
    swipeTabsEnabled: true,
    autoSaveEnabled: false,
};

const KEY_APP_SETTINGS = "@settings:app";

type AppSettingsContextValue = {
    settings: AppSettingsState;
    ready: boolean;

    setAutoScanEnabled: (value: boolean) => void;
    setScanIntervalSec: (value: ScanIntervalSec) => void;
    setSwipeTabsEnabled: (value: boolean) => void;
    setAutoSaveEnabled: (value: boolean) => void;

    resetAppSettings: () => void;
};

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

function isInterval(v: any): v is ScanIntervalSec {
    // NOTE: keep as-is (your current UI only exposes these)
    return v === 15 || v === 30 || v === 60 || v === 300 || v === 1800 || v === 3600;
}

async function loadAppSettings(): Promise<AppSettingsState> {
    const raw = await AsyncStorage.getItem(KEY_APP_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;

    try {
        const parsed = JSON.parse(raw) as Partial<AppSettingsState>;

        return {
            autoScanEnabled:
                typeof parsed.autoScanEnabled === "boolean" ? parsed.autoScanEnabled : DEFAULT_SETTINGS.autoScanEnabled,
            scanIntervalSec: isInterval(parsed.scanIntervalSec)
                ? parsed.scanIntervalSec
                : DEFAULT_SETTINGS.scanIntervalSec,
            swipeTabsEnabled:
                typeof parsed.swipeTabsEnabled === "boolean"
                    ? parsed.swipeTabsEnabled
                    : DEFAULT_SETTINGS.swipeTabsEnabled,
            autoSaveEnabled:
                typeof parsed.autoSaveEnabled === "boolean"
                    ? parsed.autoSaveEnabled
                    : DEFAULT_SETTINGS.autoSaveEnabled,
        };
    } catch {
        return DEFAULT_SETTINGS;
    }
}

async function saveAppSettings(next: AppSettingsState) {
    await AsyncStorage.setItem(KEY_APP_SETTINGS, JSON.stringify(next));
}

export function AppSettingsProvider({ children }: { children: React.ReactNode }) {
    const [settings, setSettings] = useState<AppSettingsState>(DEFAULT_SETTINGS);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const loaded = await loadAppSettings();
            if (!cancelled) {
                setSettings(loaded);
                setReady(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const patch = (partial: Partial<AppSettingsState>) => {
        setSettings((prev) => {
            const next = { ...prev, ...partial };
            void saveAppSettings(next);
            return next;
        });
    };

    const value = useMemo(
        () => ({
            settings,
            ready,
            setAutoScanEnabled: (v: boolean) => patch({ autoScanEnabled: v }),
            setScanIntervalSec: (v: ScanIntervalSec) => patch({ scanIntervalSec: v }),
            setSwipeTabsEnabled: (v: boolean) => patch({ swipeTabsEnabled: v }),
            setAutoSaveEnabled: (v: boolean) => patch({ autoSaveEnabled: v }),

            resetAppSettings: () => patch(DEFAULT_SETTINGS),
        }),
        [settings, ready]
    );

    return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings() {
    const ctx = useContext(AppSettingsContext);
    if (!ctx) throw new Error("useAppSettings must be used within AppSettingsProvider");
    return ctx;
}