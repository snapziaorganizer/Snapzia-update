import { createContext, useContext, useMemo, useState, useEffect } from "react";
import { rebaseItem } from "../utils/assetUri";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ScreenshotItem } from "../data/mockScreenshots";

type PendingContextValue = {
    pending: ScreenshotItem[];
    pendingCount: number;
    addPending: (item: ScreenshotItem) => void;
    removePending: (id: string) => void;
    clearPending: () => void;
    lastScanTime: number;
    setLastScanTime: (time: number) => void;

    // NEW
    resetPendingMeta: () => void;
};

const STORAGE_KEY = "pending:v1";
const PendingContext = createContext<PendingContextValue | null>(null);

export function PendingProvider({ children }: { children: React.ReactNode }) {
    const [pending, setPending] = useState<ScreenshotItem[]>([]);
    const [lastScanTime, setLastScanTime] = useState<number>(0);
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const raw = await AsyncStorage.getItem(STORAGE_KEY);
                if (!raw) return;

                const parsed = JSON.parse(raw) as unknown;
                if (parsed && typeof parsed === "object") {
                    const obj = parsed as any;
                    const restoredPending = Array.isArray(obj.pending) ? (obj.pending.filter(Boolean) as ScreenshotItem[]).map(rebaseItem) : [];
                    const restoredLastScanTime = typeof obj.lastScanTime === "number" ? obj.lastScanTime : 0;

                    if (!cancelled) {
                        setPending(restoredPending);
                        setLastScanTime(restoredLastScanTime);
                    }
                }
            } catch {
                // ignore
            } finally {
                if (!cancelled) setHydrated(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!hydrated) return;

        (async () => {
            try {
                await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ pending, lastScanTime }));
            } catch { }
        })();
    }, [pending, lastScanTime, hydrated]);

    const addPending = (item: ScreenshotItem) => {
        setPending((prev) => (prev.some((p) => p.id === item.id) ? prev : [item, ...prev]));
    };

    const removePending = (id: string) => {
        setPending((prev) => prev.filter((p) => p.id !== id));
    };

    const clearPending = () => setPending([]);

    const resetPendingMeta = () => setLastScanTime(0);

    const value = useMemo(
        () => ({
            pending,
            pendingCount: pending.length,
            addPending,
            removePending,
            clearPending,
            lastScanTime,
            setLastScanTime,
            resetPendingMeta,
        }),
        [pending, lastScanTime]
    );

    return <PendingContext.Provider value={value}>{children}</PendingContext.Provider>;
}

export function usePending() {
    const ctx = useContext(PendingContext);
    if (!ctx) throw new Error("usePending must be used within PendingProvider");
    return ctx;
}