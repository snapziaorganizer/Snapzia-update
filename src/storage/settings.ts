import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Language } from "../i18n/i18n";

const KEY_LANGUAGE = "@settings:language";

export async function getStoredLanguage(): Promise<Language | null> {
    const v = await AsyncStorage.getItem(KEY_LANGUAGE);
    if (v === "en" || v === "tr") return v;
    return null;
}

export async function setStoredLanguage(language: Language): Promise<void> {
    await AsyncStorage.setItem(KEY_LANGUAGE, language);
}