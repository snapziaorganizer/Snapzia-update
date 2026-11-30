export type EditorMode = "crop" | "draw";

export type Size = { width: number; height: number };

// Görsel kutusuna göre ekran koordinatı (piksel değil, ekrandaki birim)
export type Rect = { x: number; y: number; w: number; h: number };