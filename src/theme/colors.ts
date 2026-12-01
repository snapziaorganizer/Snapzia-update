// Acik temadaki renklerden koyu tema karsiligini uretir.
// Stiller acik tema renkleriyle yazilmaya devam eder.

export type Role = "bg" | "fg" | "border";

// Kuraldan farkli olmasi gereken renkler
const OVERRIDES: Record<Role, Record<string, string>> = {
    bg: {
        "#ffffff": "#17191e",
        "#f7f8fa": "#20232a",
        "#111111": "#3a3f4b",
        "#1f2937": "#3a3f4b",
    },
    fg: {},
    border: {},
};

function toHsl(hex: string): [number, number, number] {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
}

const hsl = (h: number, s: number, l: number) => {
    const a = s * Math.min(l, 1 - l);
    const f = (k: number) => {
        const x = (k + h / 30) % 12;
        const v = l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1));
        return Math.round(v * 255).toString(16).padStart(2, "0");
    };
    return `#${f(0)}${f(8)}${f(4)}`;
};

// rgba, "transparent" vb. degerler degismez.
export function toDark(color: string, role: Role): string {
    let hex = color.toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(hex)) hex = "#" + [...hex.slice(1)].map((c) => c + c).join("");
    if (!/^#[0-9a-f]{6}$/.test(hex)) return color;
    if (OVERRIDES[role][hex]) return OVERRIDES[role][hex];

    const [h, s, l] = toHsl(hex);
    const tinted = s > 0.3;

    if (role === "bg") {
        // Acik zeminler koyulasir; vurgu renkleri ayni kalir
        if (l > 0.85) return tinted ? hsl(h, 0.35, 0.18) : hsl(220, 0.12, 0.15 + (1 - l) * 0.8);
        if (l > 0.65) return hsl(h, Math.min(s, 0.3), 0.3);
        return color;
    }
    if (role === "border") {
        if (l > 0.65) return hsl(tinted ? h : 220, tinted ? 0.35 : 0.12, 0.27);
        return color;
    }
    // Yazi ve ikon: beyaz renkli butonlarda kullanildigi icin ayni kalir
    if (l > 0.95) return color;
    if (tinted && s > 0.45 && l < 0.5) return hsl(h, s, 0.72);
    if (l < 0.45) return hsl(220, 0.12, 0.93 - l * 0.55);
    if (l > 0.7) return hsl(220, 0.08, 0.4);
    return color;
}
