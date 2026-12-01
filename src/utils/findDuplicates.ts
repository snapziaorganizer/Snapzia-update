import type { ScreenshotItem } from "../data/mockScreenshots";

// Yanlis eslesme, kullanicinin farkli bir goruntuyu silmesine yol acar; bu yuzden kural siki:
// metin ayni olmali. Kisa metinlerde ayrica ±3 saniye icinde cekilmis olmali.
// Metni olmayan goruntuler kopya sayilmaz.

const MIN_TEXT = 10;
const LONG_TEXT = 40;

// Durum cubugu satirlari karsilastirmaya girmez: saat ("01:10"), OCR'in yanina ekledigi
// 1-3 karakterlik artiklarla saat ("01:10 D"), pil yuzdesi ("%40", "40%")
const STATUS_LINE = /^(\d{1,2}[:.]\d{2}(\s?\S{1,3})?|%?\d{1,3}\s?%)$/;
export const isStatusLine = (line: string) => STATUS_LINE.test(line.trim());

const normalizeText = (text: string | undefined) =>
    (text ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => !isStatusLine(line))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();

export function findDuplicateGroups(items: ScreenshotItem[]): ScreenshotItem[][] {
    const texts = items.map((item) => normalizeText(item.text));
    const groups: ScreenshotItem[][] = [];
    const visited = new Set<string>();

    for (let i = 0; i < items.length; i++) {
        if (visited.has(items[i].id) || texts[i].length < MIN_TEXT) continue;

        const a = items[i];
        const group: ScreenshotItem[] = [a];

        for (let j = i + 1; j < items.length; j++) {
            const b = items[j];
            if (visited.has(b.id) || texts[j] !== texts[i]) continue;

            // Orijinal ↔ düzenlenmiş kopya çifti duplicate değildir
            if (a.editedFrom === b.id || b.editedFrom === a.id) continue;

            const closeInTime = Math.abs((a.createdAt ?? 0) - (b.createdAt ?? 0)) <= 3000;
            if (texts[i].length >= LONG_TEXT || closeInTime) {
                group.push(b);
                visited.add(b.id);
            }
        }

        if (group.length > 1) {
            visited.add(a.id);
            groups.push(group);
        }
    }

    return groups;
}
