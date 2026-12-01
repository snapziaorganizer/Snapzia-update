import { en } from "./translations/en";
import { tr } from "./translations/tr";
import { es } from "./translations/es";
import { fr } from "./translations/fr";
import { it } from "./translations/it";
import { de } from "./translations/de";
import { ru } from "./translations/ru";

export type Language = "en" | "tr" | "es" | "fr" | "it" | "de" | "ru";

export const translations = {
    en,
    tr,
    es,
    fr,
    it,
    de,
    ru,
} as const;

// "a.b.c" şeklinde key ile obje içinde gez
function getByPath(obj: unknown, path: string): unknown {
    return path.split(".").reduce((acc: any, key) => (acc ? acc[key] : undefined), obj as any);
}

function interpolate(template: string, vars?: Record<string, string | number>) {
    if (!vars) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) =>
        vars[k] === undefined ? "" : String(vars[k])
    );
}

export function t(language: Language, key: string, vars?: Record<string, string | number>) {
    // fallback: en
    const dict = translations[language] ?? translations.en;

    const value = getByPath(dict, key);

    if (typeof value === "string") return interpolate(value, vars);

    // key bulunamazsa debug için key'i geri döndür
    return key;
}