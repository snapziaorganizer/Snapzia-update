import { File } from "expo-file-system";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { resolveFileUri } from "./assetUri";

// Dosya boyutunu okuyamazsa o dosyayi atlar; hicbiri okunamazsa null doner (rapor gizlenir).
export async function sumFileSizes(items: ScreenshotItem[]): Promise<number | null> {
    let total = 0;
    let known = 0;
    for (const item of items) {
        try {
            const uri = await resolveFileUri(item.localUri ?? item.image);
            const size = new File(uri).size;
            if (typeof size === "number" && size > 0) {
                total += size;
                known++;
            }
        } catch {
            // boyut okunamadi, atla
        }
    }
    return known > 0 ? total : null;
}

export function formatSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
