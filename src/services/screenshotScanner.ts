import * as MediaLibrary from "expo-media-library";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { analyzeScreenshot } from "../utils/autoCategory";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { toItemId } from "../utils/assetUri";

const SCREENSHOT_KEYWORDS = ["screenshot", "screen shot", "ekran görüntüsü", "ekran goruntusu", "ekran", "screenshots"];

function isScreenshotAsset(a: MediaLibrary.Asset) {
    const name = (a.filename ?? "").toLowerCase();
    const uri = (a.uri ?? "").toLowerCase();

    return (
        name.includes("screenshot") ||
        name.includes("ekran") ||
        uri.includes("/screenshots/") ||
        uri.includes("/screenshot/")
    );
}

async function findScreenshotAlbum() {
    const albums = await MediaLibrary.getAlbumsAsync();
    const match = albums.find((album) => SCREENSHOT_KEYWORDS.some((k) => album.title.toLowerCase().includes(k)));
    return match ?? (await MediaLibrary.getAlbumAsync("Screenshots"));
}

function normalizeTimeToMs(t: number) {
    if (!Number.isFinite(t) || t <= 0) return 0;
    return t < 10_000_000_000 ? t * 1000 : t;
}

function assetTimeMs(a: MediaLibrary.Asset) {
    const raw = (a.modificationTime ?? a.creationTime ?? 0) as number;
    return normalizeTimeToMs(raw);
}

export type ScanDebug = {
    permission: "granted" | "denied";
    albumUsed: string; // title or "fallback-all-photos"
    assetsTotal: number;
    newestTimeMs: number;
    lastScanTimeMs: number;
    newAssetsCount: number;
};

export type ScanResult = {
    added: number;
    newestTimeMs: number;
    items: ScreenshotItem[];
    debug: ScanDebug;
};

export async function scanForNewScreenshots(params: {
    lastScanTimeMs: number;
    existingIds: Set<string>;
    debugMode?: boolean; // debugMode true: skip analyzeScreenshot (fast)
}): Promise<ScanResult> {
    const { lastScanTimeMs, existingIds, debugMode } = params;

    if (Platform.OS === "ios") return scanIos(params);

    const { status } = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
    if (status !== "granted") {
        return {
            added: 0,
            newestTimeMs: lastScanTimeMs,
            items: [],
            debug: {
                permission: "denied",
                albumUsed: "none",
                assetsTotal: 0,
                newestTimeMs: lastScanTimeMs,
                lastScanTimeMs,
                newAssetsCount: 0,
            },
        };
    }

    const album = await findScreenshotAlbum();

    let assets: MediaLibrary.Asset[] = [];
    let albumUsed = "unknown";

    if (album) {
        albumUsed = album.title;
        const res = await MediaLibrary.getAssetsAsync({
            album,
            mediaType: ["photo"],
            sortBy: [MediaLibrary.SortBy.modificationTime],
            first: 300,
        });
        assets = res.assets;
    }

    if (assets.length === 0) {
        albumUsed = "fallback-all-photos";
        const res = await MediaLibrary.getAssetsAsync({
            mediaType: ["photo"],
            sortBy: [MediaLibrary.SortBy.modificationTime],
            first: 800,
        });

        assets = res.assets.filter(isScreenshotAsset);
    }

    if (assets.length === 0) {
        return {
            added: 0,
            newestTimeMs: lastScanTimeMs,
            items: [],
            debug: {
                permission: "granted",
                albumUsed,
                assetsTotal: 0,
                newestTimeMs: lastScanTimeMs,
                lastScanTimeMs,
                newAssetsCount: 0,
            },
        };
    }

    const newestTimeMs = Math.max(...assets.map(assetTimeMs));

    if (lastScanTimeMs === 0) {
        return {
            added: 0,
            newestTimeMs,
            items: [],
            debug: {
                permission: "granted",
                albumUsed,
                assetsTotal: assets.length,
                newestTimeMs,
                lastScanTimeMs,
                newAssetsCount: 0,
            },
        };
    }

    const newAssets = assets.filter((a) => assetTimeMs(a) > lastScanTimeMs);

    const items: ScreenshotItem[] = [];

    for (const asset of newAssets) {
        if (existingIds.has(asset.id)) continue;

        const title = asset.filename ?? "Screenshot";
        const createdAt = assetTimeMs(asset) || Date.now();

        if (debugMode) {
            // Fast path: don't run OCR/analyze in debug
            items.push({
                id: asset.id,
                image: asset.uri,
                title,
                categoryKey: "other",
                text: "",
                createdAt,
                tags: [],
            });
            continue;
        }

        const { text, categoryKey } = await analyzeScreenshot(asset.uri, title);

        items.push({
            id: asset.id,
            image: asset.uri,
            title,
            categoryKey: categoryKey ?? "other",
            text,
            createdAt,
            tags: [],
        });
    }

    return {
        added: items.length,
        newestTimeMs,
        items,
        debug: {
            permission: "granted",
            albumUsed,
            assetsTotal: assets.length,
            newestTimeMs,
            lastScanTimeMs,
            newAssetsCount: newAssets.length,
        },
    };
}

// ── iOS ──────────────────────────────────────────────────────────────────────
// Zaman filtresi yerine "islenmis ID" listesi kullanilir: boylece ilk taramada mevcut
// ekran goruntuleri ve sinirli erisimde sonradan secilen eski goruntuler de gelir.
const IOS_SEEN_KEY = "@scanner:ios_seen_ids_v1";
const IOS_BATCH = 100; // tek taramada OCR'a girecek en fazla goruntu
const IOS_PAGE = 200;

async function loadIosSeen(): Promise<string[]> {
    try {
        const parsed = JSON.parse((await AsyncStorage.getItem(IOS_SEEN_KEY)) ?? "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// Ogeler listeye eklendikten sonra cagrilir.
export async function markIosSeen(ids: string[]) {
    if (Platform.OS !== "ios" || ids.length === 0) return;
    const next = new Set([...(await loadIosSeen()), ...ids]);
    await AsyncStorage.setItem(IOS_SEEN_KEY, JSON.stringify([...next]));
}

export async function clearIosSeen() {
    await AsyncStorage.removeItem(IOS_SEEN_KEY);
}

async function scanIos(params: {
    lastScanTimeMs: number;
    existingIds: Set<string>;
    debugMode?: boolean;
}): Promise<ScanResult> {
    const { lastScanTimeMs, existingIds, debugMode } = params;

    let permission = await MediaLibrary.getPermissionsAsync(false, ["photo"]);
    if (permission.status === "undetermined") {
        permission = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
    }
    const debug: ScanDebug = {
        permission: permission.granted ? "granted" : "denied",
        albumUsed: "ios-screenshots",
        assetsTotal: 0,
        newestTimeMs: lastScanTimeMs,
        lastScanTimeMs,
        newAssetsCount: 0,
    };
    if (!permission.granted) return { added: 0, newestTimeMs: lastScanTimeMs, items: [], debug };

    const seen = new Set(await loadIosSeen());
    const fresh: MediaLibrary.Asset[] = [];
    let newestTimeMs = lastScanTimeMs;
    let after: string | undefined;

    while (fresh.length < IOS_BATCH) {
        const page = await MediaLibrary.getAssetsAsync({
            mediaType: ["photo"],
            mediaSubtypes: ["screenshot"],
            sortBy: [MediaLibrary.SortBy.creationTime],
            first: IOS_PAGE,
            after,
        });
        debug.assetsTotal += page.assets.length;

        for (const asset of page.assets) {
            newestTimeMs = Math.max(newestTimeMs, assetTimeMs(asset));
            const id = toItemId(asset.id);
            if (fresh.length < IOS_BATCH && !seen.has(id) && !existingIds.has(id)) fresh.push(asset);
        }

        if (!page.hasNextPage) break;
        after = page.endCursor;
    }

    const items: ScreenshotItem[] = [];
    for (const asset of fresh) {
        const title = asset.filename ?? "Screenshot";
        let text = "";
        let categoryKey: ScreenshotItem["categoryKey"] = "other";
        if (!debugMode) {
            try {
                const analyzed = await analyzeScreenshot(asset.uri, title);
                text = analyzed.text;
                categoryKey = analyzed.categoryKey ?? "other";
            } catch {
                // OCR basarisizsa goruntu yine listelenir
            }
        }
        items.push({
            id: toItemId(asset.id),
            image: asset.uri,
            title,
            categoryKey,
            text,
            createdAt: normalizeTimeToMs(asset.creationTime) || Date.now(),
            tags: [],
        });
    }

    debug.newestTimeMs = newestTimeMs;
    debug.newAssetsCount = items.length;
    return { added: items.length, newestTimeMs, items, debug };
}
