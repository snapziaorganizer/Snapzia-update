import AsyncStorage from "@react-native-async-storage/async-storage";

// ─── Sabitler ────────────────────────────────────────────────────────────────
const DECLINED_PREFIX = "lang_declined_";
const ACCEPTED_PREFIX = "lang_accepted_";

const LANG_DISPLAY_NAME: Record<string, string> = {
    fr: "Fransızca",
    de: "Almanca",
    es: "İspanyolca",
    it: "İtalyanca",
    pt: "Portekizce",
    ru: "Rusça",
    ar: "Arapça",
    zh: "Çince",
    ja: "Japonca",
    ko: "Korece",
    nl: "Hollandaca",
    pl: "Lehçe",
    sv: "İsveççe",
    da: "Danca",
    fi: "Fince",
    no: "Norveççe",
    cs: "Çekçe",
    ro: "Romence",
    hu: "Macarca",
    uk: "Ukraynaca",
};

// ─── In-memory state (uygulama yaşam süresi boyunca geçerli) ─────────────────
// Kullanıcının bu oturumda kabul/reddettiği diller — storage'a yazmayı beklemez
const _memAccepted = new Set<string>();
const _memDeclined = new Set<string>();

// Şu an modal açık olan diller için bekleyen Promise'ler
// Aynı dil için ikinci istek gelirse aynı Promise'e bağlanır, modal tekrar açılmaz
const _pendingByLang = new Map<string, Promise<boolean>>();

// ─── AsyncStorage yardımcıları ───────────────────────────────────────────────
async function wasDeclined(lang: string): Promise<boolean> {
    if (_memDeclined.has(lang)) return true;
    try {
        return (await AsyncStorage.getItem(DECLINED_PREFIX + lang)) === "true";
    } catch {
        return false;
    }
}

async function setDeclined(lang: string): Promise<void> {
    _memDeclined.add(lang);
    try {
        await AsyncStorage.setItem(DECLINED_PREFIX + lang, "true");
    } catch { }
}

async function wasAccepted(lang: string): Promise<boolean> {
    if (_memAccepted.has(lang)) return true;
    try {
        return (await AsyncStorage.getItem(ACCEPTED_PREFIX + lang)) === "true";
    } catch {
        return false;
    }
}

async function setAccepted(lang: string): Promise<void> {
    _memAccepted.add(lang); // hemen işaretle — storage'ı bekleme
    try {
        await AsyncStorage.setItem(ACCEPTED_PREFIX + lang, "true");
    } catch { }
}

// ─── Global listener'lar ─────────────────────────────────────────────────────
type ShowModalFn = (langName: string, resolve: (accepted: boolean) => void) => void;
type CloseModalFn = () => void;

let _showModal: ShowModalFn | null = null;
let _closeModal: CloseModalFn | null = null;

export function registerDownloadModal(fn: ShowModalFn, closeFn: CloseModalFn) {
    _showModal = fn;
    _closeModal = closeFn;
}

export function closeDownloadModal() {
    _closeModal?.();
}

// ─── Ana fonksiyon ───────────────────────────────────────────────────────────
export async function promptModelDownload(lang: string): Promise<boolean> {
    // 1. Daha önce indirdiyse (bu oturumda veya önceki oturumda) tekrar sorma
    if (await wasAccepted(lang)) return true;

    // 2. Daha önce reddettiyse tekrar sorma
    if (await wasDeclined(lang)) return false;

    // 3. Bu dil için zaten bir modal açıksa — aynı Promise'e bağlan, yeni modal açma
    const existing = _pendingByLang.get(lang);
    if (existing) return existing;

    // 4. Yeni modal aç ve Promise'i kaydet
    const langName = LANG_DISPLAY_NAME[lang] ?? lang.toUpperCase();

    const promise = new Promise<boolean>((resolve) => {
        if (!_showModal) {
            resolve(false);
            return;
        }
        _showModal(langName, async (userAccepted) => {
            if (userAccepted) {
                await setAccepted(lang);
            } else {
                await setDeclined(lang);
            }
            _pendingByLang.delete(lang); // modal kapandı, kilidi kaldır
            resolve(userAccepted);
        });
    });

    _pendingByLang.set(lang, promise);
    return promise;
}