export type CategoryKey =
    | "shopping"
    | "messages"
    | "ideas"
    | "documents"
    | "media"
    | "other"
    | "new";

export type ScreenshotItem = {
    id: string;
    image: string;
    localUri?: string; // uygulamaya kopyalanmış yerel dosya yolu
    categoryKey: CategoryKey;
    title: string;
    text?: string;
    note?: string;
    tags?: string[];
    createdAt?: number;
    editedFrom?: string; // düzenlenmiş kopyaysa orijinal öğenin id'si
};

export const mockScreenshots: ScreenshotItem[] = [];