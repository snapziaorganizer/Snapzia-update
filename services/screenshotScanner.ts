import * as MediaLibrary from "expo-media-library";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { analyzeScreenshot } from "../utils/autoCategory";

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