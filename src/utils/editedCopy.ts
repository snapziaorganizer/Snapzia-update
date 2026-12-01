import { File, Directory, Paths } from "expo-file-system";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { analyzeScreenshot } from "./autoCategory";

// Düzenleyiciden çıkan geçici görseli uygulamanın kalıcı klasörüne alır
// ve orijinale dokunmadan yeni bir ScreenshotItem üretir.
// Kullanım (editör kaydet butonunda):
//   const copy = await createEditedCopy(original, exportedUri);
//   addScreenshot(copy);

function getScreenshotsDir() {
    return new Directory(Paths.document, "screenshots");
}

function makeEditedId() {
    return `edit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function createEditedCopy(
    original: ScreenshotItem,
    editedUri: string
): Promise<ScreenshotItem> {
    const dir = getScreenshotsDir();
    if (!dir.exists) dir.create();

    const id = makeEditedId();
    const ext = editedUri.split(".").pop()?.split("?")[0] ?? "png";

    const srcFile = new File(editedUri);
    const destFile = new File(dir, `${id}.${ext}`);
    srcFile.copy(destFile);

    // Geçici dosyayı temizle (hata olursa önemli değil)
    try {
        srcFile.delete();
    } catch {
        // ignore
    }

    // Orijinalin metnini miras ALMA: siyah kutuyla kapatılan bilgi (IBAN vb.)
    // arama metninde kalmasın ve duplicate tespiti yanlış tetiklenmesin.
    // Düzenlenmiş görselden OCR'ı yeniden çalıştırıyoruz.
    let text = "";
    try {
        const analyzed = await analyzeScreenshot(destFile.uri, original.title);
        text = analyzed.text ?? "";
    } catch {
        // OCR başarısızsa boş bırak
    }

    return {
        id,
        image: destFile.uri,
        localUri: destFile.uri,
        categoryKey: original.categoryKey,
        title: original.title,
        text,
        tags: original.tags ? [...original.tags] : [],
        createdAt: Date.now(),
        editedFrom: original.id,
    };
}