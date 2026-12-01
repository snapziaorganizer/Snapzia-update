import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { rebaseDocumentUri } from "../utils/assetUri";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ReminderItem = {
    id: string;
    screenshotId: string;
    screenshotUri: string;
    title: string;
    dueDate: number;
    notificationId: string;
    createdAt: number;
    completedAt?: number;   // dolu ise geçmiş, boş ise aktif
};

type ReminderContextValue = {
    reminders: ReminderItem[];
    quota: number;
    hydrated: boolean;
    addReminder: (item: ReminderItem) => void;
    removeReminder: (id: string) => void;
    markCompleted: (id: string) => void;    // geçmişe taşı, silme
    decrementQuota: () => void;
    incrementQuota: (amount: number) => void;
    setQuotaUnlimited: () => void;
    getRemindersForScreenshot: (screenshotId: string) => ReminderItem[];
};

export const FREE_QUOTA = 5;
export const UNLIMITED = -1;

const STORAGE_KEY = "reminders:v1";
const QUOTA_KEY = "reminders:quota:v1";

const ReminderContext = createContext<ReminderContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ReminderProvider({ children }: { children: React.ReactNode }) {
    const [reminders, setReminders] = useState<ReminderItem[]>([]);
    const [quota, setQuota] = useState<number>(FREE_QUOTA);
    const [hydrated, setHydrated] = useState(false);

    // Hydrate
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [rawReminders, rawQuota] = await Promise.all([
                    AsyncStorage.getItem(STORAGE_KEY),
                    AsyncStorage.getItem(QUOTA_KEY),
                ]);
                if (cancelled) return;
                setReminders(
                    rawReminders
                        ? (JSON.parse(rawReminders) as ReminderItem[]).map((r) => ({
                              ...r,
                              screenshotUri: r.screenshotUri && rebaseDocumentUri(r.screenshotUri),
                          }))
                        : []
                );
                setQuota(rawQuota !== null ? Number(rawQuota) : FREE_QUOTA);
            } catch {
                if (!cancelled) { setReminders([]); setQuota(FREE_QUOTA); }
            } finally {
                if (!cancelled) setHydrated(true);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    // Persist reminders
    useEffect(() => {
        if (!hydrated) return;
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reminders)).catch(() => {});
    }, [reminders, hydrated]);

    // Persist quota
    useEffect(() => {
        if (!hydrated) return;
        AsyncStorage.setItem(QUOTA_KEY, String(quota)).catch(() => {});
    }, [quota, hydrated]);

    // 30 günden eski tamamlanmışları temizle
    useEffect(() => {
        if (!hydrated) return;
        const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
        setReminders((prev) =>
            prev.filter((r) => !r.completedAt || r.completedAt > cutoff)
        );
    }, [hydrated]);

    const addReminder = useCallback((item: ReminderItem) => {
        setReminders((prev) => (prev.some((r) => r.id === item.id) ? prev : [item, ...prev]));
    }, []);

    const removeReminder = useCallback((id: string) => {
        setReminders((prev) => prev.filter((r) => r.id !== id));
    }, []);

    // Reminder'ı silmek yerine completedAt ile işaretle — geçmişte görünsün
    const markCompleted = useCallback((id: string) => {
        setReminders((prev) =>
            prev.map((r) => (r.id === id ? { ...r, completedAt: Date.now() } : r))
        );
    }, []);

    const decrementQuota = useCallback(() => {
        setQuota((prev) => (prev === UNLIMITED ? prev : Math.max(0, prev - 1)));
    }, []);

    const incrementQuota = useCallback((amount: number) => {
        setQuota((prev) => (prev === UNLIMITED ? prev : prev + amount));
    }, []);

    const setQuotaUnlimited = useCallback(() => setQuota(UNLIMITED), []);

    const getRemindersForScreenshot = useCallback(
        (screenshotId: string) => reminders.filter((r) => r.screenshotId === screenshotId),
        [reminders]
    );

    const value: ReminderContextValue = {
        reminders, quota, hydrated,
        addReminder, removeReminder, markCompleted,
        decrementQuota, incrementQuota, setQuotaUnlimited,
        getRemindersForScreenshot,
    };

    return (
        <ReminderContext.Provider value={value}>
            {children}
        </ReminderContext.Provider>
    );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useReminderStore(): ReminderContextValue {
    const ctx = useContext(ReminderContext);
    if (!ctx) throw new Error("useReminderStore must be used within ReminderProvider");
    return ctx;
}