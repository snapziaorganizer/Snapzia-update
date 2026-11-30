import { createContext, useContext, useMemo, useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Directory, Paths } from "expo-file-system";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { rebaseItem, resolveFileUri } from "../utils/assetUri";

function getScreenshotsDir() {
    return new Directory(Paths.document, "screenshots");
}

async function ensureDir() {
    const dir = getScreenshotsDir();
    if (!dir.exists) dir.create();
}

// ── Başlık üretimi ────────────────────────────────────────────────────────────
// Ham dosya adı ("Screenshot_20261107_170153_SnapZia.jpg") yerine anlamlı başlık:
//   1. OCR metninin ilk anlamlı satırı
//   2. Kaynak uygulama + tarih
//   3. "Screenshot" + tarih
// Kullanıcının verdiği (ham dosya adı gibi görünmeyen) başlıklara dokunmaz.
const RAW_NAME_RE = /^screenshot[_\-\s]?\d{6,}|\.(jpe?g|png|webp|heic)$/i;
const APP_FROM_NAME_RE = /^screenshot[_\-\s]?\d{8}[_\-]\d{6}[_\-](.+?)(\.\w+)?$/i;

function buildTitle(item: ScreenshotItem): string {
    if (!RAW_NAME_RE.test(item.title ?? "")) return item.title;

    const line = (item.text ?? "")
        .split("\n")
        .map((l) => l.replace(/\s+/g, " ").trim())
        .find((l) => (l.match(/[\p{L}\p{N}]/gu) ?? []).length >= 4);
    if (line) return line.length > 40 ? `${line.slice(0, 40).trim()}…` : line;

    const d = new Date(item.createdAt ?? Date.now());
    const when =
        d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) +
        ", " +
        d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    const app = APP_FROM_NAME_RE.exec(item.title ?? "")?.[1]?.replace(/[_\-]+/g, " ");
    return `${app || "Screenshot"} · ${when}`;
}

// ── Duplicate tespiti ─────────────────────────────────────────────────────────
// İki SS duplicate sayılır eğer:
//   1. createdAt farkı ±3 saniye içindeyse, VEYA
//   2. OCR metni birebir aynıysa (boş değilse)
// İstisna: biri diğerinin düzenlenmiş kopyasıysa (editedFrom) duplicate sayılmaz.
// Sonuç: birbirine benzeyen çiftlerin listesi [[a, b], [c, d], ...]
export function findDuplicateGroups(items: ScreenshotItem[]): ScreenshotItem[][] {
    const groups: ScreenshotItem[][] = [];
    const visited = new Set<string>();

    for (let i = 0; i < items.length; i++) {
        if (visited.has(items[i].id)) continue;

        const group: ScreenshotItem[] = [items[i]];

        for (let j = i + 1; j < items.length; j++) {
            if (visited.has(items[j].id)) continue;

            const a = items[i];
            const b = items[j];

            // Orijinal ↔ düzenlenmiş kopya çifti duplicate değildir
            if (a.editedFrom === b.id || b.editedFrom === a.id) continue;

            const timeDiff = Math.abs((a.createdAt ?? 0) - (b.createdAt ?? 0));
            const sameTime = timeDiff <= 3000;

            const aText = (a.text ?? "").trim();
            const bText = (b.text ?? "").trim();
            const sameText = aText.length > 10 && aText === bText;

            if (sameTime || sameText) {
                group.push(b);
                visited.add(b.id);
            }
        }

        if (group.length > 1) {
            visited.add(items[i].id);
            groups.push(group);
        }
    }

    return groups;
}

type ScreenshotsContextValue = {
    screenshots: ScreenshotItem[];
    addScreenshot: (item: ScreenshotItem) => void;
    removeScreenshot: (id: string) => void;
    findScreenshot: (id: string) => ScreenshotItem | undefined;

    updateScreenshotTitle: (id: string, title: string) => void;
    updateScreenshotNote: (id: string, note: string) => void;
    updateScreenshotCategory: (id: string, categoryKey: ScreenshotItem["categoryKey"]) => void;
    saveScreenshotLocally: (id: string) => Promise<boolean>;
    removeMultiple: (ids: string[]) => void;
    saveMultipleLocally: (ids: string[]) => Promise<void>;

    duplicateGroups: ScreenshotItem[][];
    duplicateCount: number;

    hydrated: boolean;
    clearScreenshots: () => void;
};

const STORAGE_KEY = "screenshots:v1";
const ScreenshotsContext = createContext<ScreenshotsContextValue | null>(null);

export function ScreenshotsProvider({ children }: { children: React.ReactNode }) {
    const [screenshots, setScreenshots] = useState<ScreenshotItem[]>([]);
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const raw = await AsyncStorage.getItem(STORAGE_KEY);

                if (!raw) {
                    if (!cancelled) setScreenshots([]);
                    return;
                }

                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    const restored = (parsed.filter(Boolean) as ScreenshotItem[]).map(rebaseItem);
                    if (!cancelled) setScreenshots(restored);
                } else {
                    if (!cancelled) setScreenshots([]);
                }
            } catch {
                if (!cancelled) setScreenshots([]);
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
                await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(screenshots));
            } catch {
                // ignore
            }
        })();
    }, [screenshots, hydrated]);

    const addScreenshot = (item: ScreenshotItem) => {
        const next = { ...item, title: buildTitle(item) };
        setScreenshots((prev) => (prev.some((s) => s.id === next.id) ? prev : [next, ...prev]));
    };

    const removeScreenshot = (id: string) => {
        setScreenshots((prev) => prev.filter((s) => s.id !== id));
    };

    const clearScreenshots = () => {
        setScreenshots([]);
    };

    const findScreenshot = (id: string) => screenshots.find((s) => s.id === id);

    const updateScreenshotTitle = (id: string, title: string) => {
        setScreenshots((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)));
    };

    const updateScreenshotNote = (id: string, note: string) => {
        setScreenshots((prev) => prev.map((s) => (s.id === id ? { ...s, note } : s)));
    };

    const updateScreenshotCategory = (id: string, categoryKey: ScreenshotItem["categoryKey"]) => {
        setScreenshots((prev) => prev.map((s) => (s.id === id ? { ...s, categoryKey } : s)));
    };

    const saveScreenshotLocally = async (id: string): Promise<boolean> => {
        const item = screenshots.find((s) => s.id === id);
        if (!item) return false;
        if (item.localUri) return true;

        try {
            await ensureDir();
            const dir = getScreenshotsDir();
            const source = await resolveFileUri(item.image);
            const ext = source.split(".").pop()?.split("?")[0] ?? "jpg";
            const srcFile = new File(source);
            const destFile = new File(dir, `${id}.${ext}`);
            srcFile.copy(destFile);
            const dest = destFile.uri;
            setScreenshots((prev) =>
                prev.map((s) => (s.id === id ? { ...s, localUri: dest } : s))
            );
            return true;
        } catch {
            return false;
        }
    };

    const removeMultiple = (ids: string[]) => {
        const idSet = new Set(ids);
        setScreenshots((prev) => prev.filter((s) => !idSet.has(s.id)));
    };

    const saveMultipleLocally = async (ids: string[]): Promise<void> => {
        for (const id of ids) {
            await saveScreenshotLocally(id);
        }
    };

    const duplicateGroups = useMemo(() => findDuplicateGroups(screenshots), [screenshots]);
    const duplicateCount = useMemo(() => duplicateGroups.reduce((sum, g) => sum + g.length - 1, 0), [duplicateGroups]);

    const value = useMemo(
        () => ({
            screenshots,
            addScreenshot,
            removeScreenshot,
            findScreenshot,
            updateScreenshotTitle,
            updateScreenshotNote,
            updateScreenshotCategory,
            saveScreenshotLocally,
            removeMultiple,
            saveMultipleLocally,
            duplicateGroups,
            duplicateCount,
            hydrated,
            clearScreenshots,
        }),
        [screenshots, hydrated, duplicateGroups, duplicateCount]
    );

    return <ScreenshotsContext.Provider value={value}>{children}</ScreenshotsContext.Provider>;
}

export function useScreenshots() {
    const ctx = useContext(ScreenshotsContext);
    if (!ctx) throw new Error("useScreenshots must be used within ScreenshotsProvider");
    return ctx;
}