import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";
import { toDark, type Role } from "./colors";

// Gecerli tema. ThemeProvider degistirir ve ekran agacini yeniden kurar.
let isDark = false;
export const setDarkTheme = (value: boolean) => {
    isDark = value;
};

export const bg = (c: string) => (isDark ? toDark(c, "bg") : c);
export const fg = (c: string) => (isDark ? toDark(c, "fg") : c);
export const border = (c: string) => (isDark ? toDark(c, "border") : c);

function roleOf(key: string): Role | null {
    if (key === "backgroundColor") return "bg";
    if (key === "color" || key === "tintColor") return "fg";
    if (/^border\w*Color$/.test(key)) return "border";
    return null; // shadowColor vb.
}

type Sheet = Record<string, ViewStyle | TextStyle | ImageStyle>;

function darken<T extends Sheet>(sheet: T): T {
    const out: Record<string, Record<string, unknown>> = {};
    for (const [name, style] of Object.entries(sheet)) {
        const next: Record<string, unknown> = { ...(style as object) };
        for (const [key, value] of Object.entries(next)) {
            const role = roleOf(key);
            if (role && typeof value === "string") next[key] = toDark(value, role);
        }
        out[name] = next;
    }
    return out as unknown as T;
}

// StyleSheet.create yerine: styles.x her okundugunda gecerli temanin stilini verir.
export function themed<T extends Sheet>(sheet: T & Sheet): T {
    const light = StyleSheet.create(sheet) as T;
    let dark: T | undefined;
    const result = {} as T;
    for (const name of Object.keys(sheet) as (keyof T)[]) {
        Object.defineProperty(result, name, {
            enumerable: true,
            get: () => (isDark ? (dark ??= StyleSheet.create(darken(sheet)) as T) : light)[name],
        });
    }
    return result;
}
