import { File, Directory, Paths } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { analyzeScreenshot } from "./autoCategory";

// Galeriden elle seçilen görselleri uygulamanın kalıcı klasörüne kopyalar ve mevcut
// hattan geçirir (OCR + kategori). Seçici geçici bir kopya verir; orijinal fotoğrafa dokunulmaz.
const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif"]);

function getScreenshotsDir() {
    return new Directory(Paths.document, "screenshots");
}

export async function importPickedImages(assets: ImagePickerAsset[]): Promise<ScreenshotItem[]> {
    const dir = getScreenshotsDir();
    if (!dir.exists) dir.create();

    const items: ScreenshotItem[] = [];

    for (const asset of assets) {
        try {
            const id = `pick_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const rawExt = (asset.fileName ?? asset.uri).split(".").pop()?.split("?")[0]?.toLowerCase() ?? "";
            const ext = ALLOWED_EXT.has(rawExt) ? rawExt : "jpg";

            const src = new File(asset.uri);
            const dest = new File(dir, `${id}.${ext}`);
            src.copy(dest);

            // Yalnız seçicinin kendi geçici kopyası silinir; orijinal fotoğraf asla silinmez.
            if (asset.uri.includes("ImagePicker")) {
                try {
                    src.delete();
                } catch {
                    // ignore
                }
            }

            const title = asset.fileName ?? "Image";
            let text = "";
            let categoryKey: ScreenshotItem["categoryKey"] = "other";
            try {
                const analyzed = await analyzeScreenshot(dest.uri, title);
                text = analyzed.text ?? "";
                categoryKey = analyzed.categoryKey ?? "other";
            } catch {
                // OCR başarısızsa "diğer" kategorisinde, metinsiz eklenir
            }

            items.push({
                id,
                image: dest.uri,
                localUri: dest.uri,
                categoryKey,
                title,
                text,
                tags: [],
                createdAt: Date.now(),
            });
        } catch {
            // Bu görsel eklenemedi, diğerlerine devam et
        }
    }

    return items;
}
