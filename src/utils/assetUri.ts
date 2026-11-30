import * as MediaLibrary from "expo-media-library";
import { Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { ScreenshotItem } from "../data/mockScreenshots";

// iOS'a ozel gorsel adresi islemleri. Android'de tum fonksiyonlar girdiyi aynen dondurur.

// iOS asset ID'si "/" icerir; yonlendirme ve dosya adlarinda sorun cikarir.
export function toItemId(assetId: string): string {
    return Platform.OS === "ios" ? assetId.replace(/\//g, "_") : assetId;
}

// ph:// adresini okunabilir file:// adresine cevirir. Sonuc kalici saklanmamali.
export async function resolveFileUri(uri: string): Promise<string> {
    if (Platform.OS !== "ios" || !uri.startsWith("ph://")) return uri;
    const info = await MediaLibrary.getAssetInfoAsync(uri.slice("ph://".length));
    if (!info.localUri) throw new Error("asset has no local file");
    return info.localUri.split("#")[0];
}

// iOS'ta uygulama klasorunun yolu guncellemede degisir; kayitli yolu yeniden kurar.
export function rebaseDocumentUri(uri: string): string {
    if (Platform.OS !== "ios") return uri;
    const marker = "/Documents/screenshots/";
    const i = uri.indexOf(marker);
    if (i < 0) return uri;
    return `${Paths.document.uri.replace(/\/$/, "")}/screenshots/${uri.slice(i + marker.length)}`;
}

export function rebaseItem(item: ScreenshotItem): ScreenshotItem {
    if (Platform.OS !== "ios") return item;
    return {
        ...item,
        image: rebaseDocumentUri(item.image),
        localUri: item.localUri ? rebaseDocumentUri(item.localUri) : item.localUri,
    };
}
