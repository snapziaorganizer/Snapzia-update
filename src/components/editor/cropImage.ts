import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// Kırpma alanı: görselin 0..1 arası oranları (sol, üst, genişlik, yükseklik)
export type CropFraction = { x: number; y: number; w: number; h: number };

export type CropResult = {
    uri: string;
    sourceWidth: number; // manipulator'ın okuduğu gerçek boyut
    sourceHeight: number;
    pixelRect: { originX: number; originY: number; width: number; height: number };
    outWidth: number;
    outHeight: number;
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

// Bellek: native tarafta tutulan nesneleri bırak
function release(obj: unknown) {
    (obj as { release?: () => void }).release?.();
}

// Görselin, kırpmayı yapacak olan manipulator'a göre gerçek boyutu
async function readSize(uri: string) {
    const ctx = ImageManipulator.manipulate(uri);
    try {
        const ref = await ctx.renderAsync();
        const size = { width: ref.width, height: ref.height };
        release(ref);
        return size;
    } finally {
        release(ctx);
    }
}

// Oran → piksel çevirmesini manipulator'ın kendi boyutuna göre yapar.
// Yeni (geçici) PNG üretir, orijinale dokunmaz. PNG: yazı netliği bozulmasın.
export async function cropImageByFraction(uri: string, f: CropFraction): Promise<CropResult> {
    const { width: W, height: H } = await readSize(uri);

    const originX = clamp(Math.round(f.x * W), 0, W - 1);
    const originY = clamp(Math.round(f.y * H), 0, H - 1);
    const width = clamp(Math.round(f.w * W), 1, W - originX);
    const height = clamp(Math.round(f.h * H), 1, H - originY);

    const ctx = ImageManipulator.manipulate(uri);
    ctx.crop({ originX, originY, width, height });

    const rendered = await ctx.renderAsync();
    try {
        const out = await rendered.saveAsync({ format: SaveFormat.PNG });
        return {
            uri: out.uri,
            sourceWidth: W,
            sourceHeight: H,
            pixelRect: { originX, originY, width, height },
            outWidth: out.width,
            outHeight: out.height,
        };
    } finally {
        release(rendered);
        release(ctx);
    }
}