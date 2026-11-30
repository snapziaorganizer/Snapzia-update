import AsyncStorage from "@react-native-async-storage/async-storage";

// ─── Sabitler ────────────────────────────────────────────────────────────────
const CACHE_PREFIX = "lang_cache_";

// Direkt match yapılacak diller — çeviri gerekmez
const DIRECT_MATCH_LANGS = ["tr", "en"];

// eslint-disable-next-line @typescript-eslint/no-var-requires
const IdentifyLanguages = require("@react-native-ml-kit/identify-languages").default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const TranslateText = require("@react-native-ml-kit/translate-text").default;

// ─── Cache ───────────────────────────────────────────────────────────────────
async function getCached(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(CACHE_PREFIX + key);
  } catch {
    return null;
  }
}

async function setCached(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_PREFIX + key, value);
  } catch {}
}

// ─── Dil tespit et ───────────────────────────────────────────────────────────
export async function detectLanguage(text: string): Promise<string> {
  try {
    const lang: string = await IdentifyLanguages.identify(text);
    console.log("🌍 Tespit edilen dil:", lang);
    return lang ?? "en";
  } catch (e) {
    console.log("🌍 Dil tespiti hatası:", e);
    return "en";
  }
}

// ─── Ana fonksiyon ───────────────────────────────────────────────────────────
export async function normalizeToEnglish(
  text: string,
  onModelNeeded?: (lang: string) => Promise<boolean>
): Promise<{ text: string; translated: boolean; lang: string }> {

  // 1. Dil tespit et
  const lang = await detectLanguage(text);
  console.log("🔤 tespit edilen dil:", lang);

  // 2. TR veya EN ise direkt dön
  if (DIRECT_MATCH_LANGS.includes(lang)) {
    console.log("✅ Direkt match — çeviri gerekmez");
    return { text, translated: false, lang };
  }

  // 3. Cache'de var mı?
  const cacheKey = `${lang}_${text.slice(0, 100)}`;
  const cached = await getCached(cacheKey);
  if (cached) {
    console.log("💾 Cache'den geldi");
    return { text: cached, translated: true, lang };
  }

  // 4. Kullanıcıya sor (model indirme)
  if (onModelNeeded) {
    const accepted = await onModelNeeded(lang);
    if (!accepted) {
      console.log("❌ Kullanıcı reddetti — fallback");
      return { text, translated: false, lang };
    }
  }

  // 5. Çevir (downloadModelIfNeeded: true — model otomatik indirilir)
  try {
    console.log("🔄 Çeviriliyor:", lang, "→ en");
    const result = await TranslateText.translate({
      text,
      sourceLanguage: lang,
      targetLanguage: "en",
      downloadModelIfNeeded: true,
      requireWifi: false,
    });

    const translated: string = result?.text ?? result;
    console.log("✅ Çeviri tamamlandı:", String(translated).slice(0, 80));
    await setCached(cacheKey, String(translated));
    return { text: String(translated), translated: true, lang };
  } catch (e) {
    console.log("❌ Çeviri hatası:", e);
    return { text, translated: false, lang };
  }
}