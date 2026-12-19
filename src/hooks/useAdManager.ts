/**
 * useAdManager — İki katmanlı Interstitial reklam yöneticisi
 *
 * BÜYÜK İŞLEMLER (showInterstitialAd):
 *   - Manuel tarama, toplu ekleme/silme
 *   - Minimum 2 dakika bekleme
 *   - Oturumda max 5 reklam
 *
 * KÜÇÜK İŞLEMLER (showQuickAd):
 *   - Favori ekleme, kategori değiştirme, tek ss işlemleri
 *   - Minimum 2 dakika bekleme (büyük reklamdan bağımsız sayaç)
 *   - Oturumda max 8 reklam
 *
 * Her iki sayaç da birbirinden bağımsız çalışır.
 * Reklam yüklenemezse sessizce geçer, kullanıcıyı engelleme.
 *
 * isPremium true ise tüm reklamlar sessizce atlanır.
 */

import { useEffect, useCallback, useState } from "react";
import { Platform } from "react-native";
import {
    InterstitialAd,
    RewardedAd,
    RewardedAdEventType,
    AdEventType,
    TestIds,
    NativeAd,
} from "react-native-google-mobile-ads";
import { usePurchases } from "./usePurchases";

// ── Tanı logları (yalnız __DEV__) ──
// LOADED sayısı ile SHOWN (OPENED) sayısı karşılaştırılabilsin diye sayaçlar tutulur.
// Native için: slot görünür oldu → istek atıldı → yüklendi → render edildi.
const adLog = (...args: unknown[]) => {
    if (__DEV__) console.log(...args);
};
const adStats = {
    interstitial: { requested: 0, loaded: 0, error: 0, shown: 0, closed: 0 },
    native: { visible: 0, requested: 0, loaded: 0, error: 0, rendered: 0 },
};
const nativeSeenVisible = new Set<string>();
const nativeSeenRendered = new Set<string>();
function logStats(event: string) {
    if (__DEV__) adLog(`[AdStats] ${event} →`, JSON.stringify(adStats));
}

/** NativeAdCard reklamı ilk kez ekrana bastığında çağırır (yalnız log). */
export function logNativeRendered(slot: string) {
    if (nativeSeenRendered.has(slot)) return;
    nativeSeenRendered.add(slot);
    adStats.native.rendered++;
    logStats(`native render edildi (${slot})`);
}

// ── Reklam Kimlikleri ──
const AD_UNIT_ID = __DEV__
    ? TestIds.INTERSTITIAL
    : Platform.select({
        ios: "ca-app-pub-4166860490841357/1777620670",
        default: "ca-app-pub-4166860490841357/1704750903",
    })!;

const NATIVE_AD_UNIT_ID = __DEV__
    ? TestIds.NATIVE
    : Platform.select({
        ios: "ca-app-pub-4166860490841357/9931442866",
        default: "ca-app-pub-4166860490841357/9222717653",
    })!;

const REWARDED_AD_UNIT_ID = __DEV__
    ? TestIds.REWARDED
    : Platform.select({
        ios: "ca-app-pub-4166860490841357/9749545237",
        default: "ca-app-pub-4166860490841357/4618508641",
    })!;

// ── Büyük işlem sabitleri ──
const BIG_MIN_INTERVAL_MS = 75 * 1000; // 75 sn
const BIG_MAX_PER_SESSION = 5;

// ── Küçük işlem sabitleri ──
const SMALL_MIN_INTERVAL_MS = 75 * 1000; // 75 sn
const SMALL_MAX_PER_SESSION = 8;

// Küçük işlem tetikleyicileri (silme, klasöre ekleme vb.) her çağrıda değil,
// her N'inci çağrıda denenir — kullanıcıyı sıkboğaz etmemek için.
const QUICK_ACTION_THRESHOLD = 2;

// ── Oturum genelinde paylaşılan sayaçlar ──
let bigAdCount = 0;
let bigLastShownAt = 0;
let smallAdCount = 0;
let smallLastShownAt = 0;
let quickActionCounter = 0;

// ── AdMob initialize sinyali ──
let adsInitialized = false;
let adsInitResolve: (() => void) | null = null;
const adsReadyPromise = new Promise<void>((resolve) => {
    adsInitResolve = resolve;
});

export function notifyAdsInitialized() {
    adLog("[AdManager] notifyAdsInitialized çağrıldı");
    adsInitialized = true;
    adsInitResolve?.();
}

// ── Tek reklam instance yönetimi ──
let sharedAd: InterstitialAd | null = null;
let isLoaded = false;
let isLoading = false;
let loadedAt = 0;
let sharedUnsubs: Array<() => void> = [];
let expireTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelayMs = 30_000; // no-fill durumunda üstel artar, max 5 dk
const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;

// AdMob interstitial'ları yüklendikten ~1 saat sonra geçersiz olur; 50 dk sonrasını bayat say.
const INTERSTITIAL_MAX_AGE_MS = 50 * 60 * 1000;

// Kapanıştan sonra reklamı hemen yüklemek yerine, bir sonraki gösterim uygun olmaya
// PRELOAD_LEAD_MS kala yükle: reklam gösterilebilecek zamana taze ve hazır yetişir,
// gösterilemeyecek zamanlarda boşuna istek atılmaz.
const PRELOAD_LEAD_MS = 15_000;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

/** Büyük ya da küçük işlem sayacından hangisi önce uygun olacaksa onun zamanı (limit doluysa Infinity). */
function nextEligibleAt(): number {
    const big = bigAdCount >= BIG_MAX_PER_SESSION ? Infinity : bigLastShownAt + BIG_MIN_INTERVAL_MS;
    const small = smallAdCount >= SMALL_MAX_PER_SESSION ? Infinity : smallLastShownAt + SMALL_MIN_INTERVAL_MS;
    return Math.min(big, small);
}

function scheduleReload() {
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = null;
    const at = nextEligibleAt();
    if (!Number.isFinite(at)) {
        adLog("[AdManager] oturum limitleri doldu, yeniden yüklenmeyecek");
        return;
    }
    const delay = Math.max(0, at - PRELOAD_LEAD_MS - Date.now());
    adLog(`[AdManager] yeniden yükleme ${Math.round(delay / 1000)} sn sonra planlandı`);
    reloadTimer = setTimeout(() => {
        reloadTimer = null;
        loadSharedAd();
    }, delay);
}

function isAdFresh(): boolean {
    return isLoaded && !!sharedAd && Date.now() - loadedAt < INTERSTITIAL_MAX_AGE_MS;
}

function clearExpireTimer() {
    if (expireTimer) {
        clearTimeout(expireTimer);
        expireTimer = null;
    }
}

/** Yüklü reklamı at (bayat ya da show() hata verdi): dinleyicileri temizle, yeniden yükle. */
function discardSharedAd(reason: string) {
    adLog("[AdManager] Interstitial atıldı:", reason);
    clearExpireTimer();
    sharedUnsubs.forEach((u) => u());
    sharedUnsubs = [];
    isLoaded = false;
    isLoading = false;
    sharedAd = null;
    loadSharedAd();
}

async function loadSharedAd() {
    if (!adsInitialized) {
        adLog("[AdManager] AdMob henüz initialize olmadı, bekleniyor...");
        await adsReadyPromise;
        adLog("[AdManager] AdMob hazır, yükleme başlıyor");
    }

    if (isLoading || isLoaded) {
        adLog("[AdManager] loadSharedAd atlandı — isLoading:", isLoading, "isLoaded:", isLoaded);
        return;
    }
    if (!Number.isFinite(nextEligibleAt())) return; // oturum limitleri doldu, gösterilemeyecek reklamı yükleme
    isLoading = true;
    adLog("[AdManager] Interstitial yükleniyor... AD_UNIT_ID:", AD_UNIT_ID);

    const ad = InterstitialAd.createForAdRequest(AD_UNIT_ID, {
        requestNonPersonalizedAdsOnly: false,
    });
    adStats.interstitial.requested++;
    logStats("interstitial istendi");

    const unsubLoaded = ad.addAdEventListener(AdEventType.LOADED, () => {
        adLog("[AdManager] ✅ Interstitial yüklendi");
        adStats.interstitial.loaded++;
        logStats("interstitial LOADED");
        isLoaded = true;
        isLoading = false;
        sharedAd = ad;
        loadedAt = Date.now();
        retryDelayMs = 30_000;
        // Hiç gösterilmezse 50 dk sonra bayatlamadan yenile
        clearExpireTimer();
        expireTimer = setTimeout(() => {
            if (sharedAd === ad) discardSharedAd("bayatladı (zamanlayıcı)");
        }, INTERSTITIAL_MAX_AGE_MS);
    });

    const unsubError = ad.addAdEventListener(AdEventType.ERROR, (err) => {
        adLog("[AdManager] ❌ Interstitial hata:", JSON.stringify(err));
        adStats.interstitial.error++;
        logStats("interstitial ERROR");
        clearExpireTimer();
        sharedUnsubs.forEach((u) => u());
        sharedUnsubs = [];
        isLoaded = false;
        isLoading = false;
        sharedAd = null;
        setTimeout(loadSharedAd, retryDelayMs);
        retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
    });

    const unsubOpened = ad.addAdEventListener(AdEventType.OPENED, () => {
        adStats.interstitial.shown++;
        logStats("interstitial SHOWN (OPENED)");
    });

    const unsubClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
        adLog("[AdManager] Interstitial kapatıldı, sonraki yükleme planlanıyor...");
        adStats.interstitial.closed++;
        logStats("interstitial CLOSED");
        clearExpireTimer();
        sharedUnsubs.forEach((u) => u());
        sharedUnsubs = [];
        isLoaded = false;
        sharedAd = null;
        scheduleReload();
    });

    sharedUnsubs = [unsubLoaded, unsubError, unsubOpened, unsubClosed];
    ad.load();
}

async function tryShowAd(): Promise<boolean> {
    adLog("[AdManager] tryShowAd — isLoaded:", isLoaded, "fresh:", isAdFresh());
    if (!isLoaded || !sharedAd) return false;
    if (!isAdFresh()) {
        discardSharedAd("bayat, gösterilmedi");
        return false;
    }
    try {
        await sharedAd.show();
        return true;
    } catch (err) {
        adLog("[AdManager] ❌ show() hatası:", err);
        discardSharedAd("show() hata verdi");
        return false;
    }
}

// ── Rewarded Ad ──────────────────────────────────────────────────────────────
// Kullanıcı videoyu izlerse onReward() çağrılır (+2 kota)
export function showRewardedAd(onReward: () => void): Promise<boolean> {
    return new Promise(async (resolve) => {
        // AdMob initialize olduysa devam et, olmadıysa max 5sn bekle
        if (!adsInitialized) {
            await Promise.race([
                adsReadyPromise,
                new Promise<void>((r) => setTimeout(r, 5000)),
            ]);
        }

        const ad = RewardedAd.createForAdRequest(REWARDED_AD_UNIT_ID, {
            requestNonPersonalizedAdsOnly: false,
        });

        let rewarded = false;
        let settled = false;

        const settle = (result: boolean) => {
            if (settled) return;
            settled = true;
            resolve(result);
        };

        const unsubEarned = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
            adLog("[RewardedAd] ✅ Ödül kazanıldı");
            rewarded = true;
            onReward();
        });

        const unsubLoaded = ad.addAdEventListener(RewardedAdEventType.LOADED, async () => {
            adLog("[RewardedAd] Yüklendi, gösteriliyor...");
            try {
                await ad.show();
            } catch (e) {
                adLog("[RewardedAd] ❌ show hatası:", e);
                unsubEarned();
                unsubLoaded();
                unsubError();
                settle(false);
            }
        });

        const unsubError = ad.addAdEventListener(AdEventType.ERROR, (e) => {
            adLog("[RewardedAd] ❌ Yükleme hatası:", e);
            unsubEarned();
            unsubLoaded();
            unsubError();
            settle(false);
        });

        const unsubClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
            adLog("[RewardedAd] Kapatıldı, ödül:", rewarded);
            unsubEarned();
            unsubLoaded();
            unsubError();
            unsubClosed();
            settle(rewarded);
        });

        ad.load();
    });
}

// ── Native Ad ─────────────────────────────────────────────────────────────────
// Slot başına tek reklam: FlatList'te kart unmount/remount olunca yeniden istek atılmaz.
const NATIVE_CACHE_TTL_MS = 50 * 60 * 1000; // native reklamlar ~1 saatte expire olur
const nativeAdCache = new Map<string, { ad: NativeAd; at: number }>();

function getCachedNativeAd(slot: string): NativeAd | null {
    const hit = nativeAdCache.get(slot);
    if (!hit) return null;
    if (Date.now() - hit.at > NATIVE_CACHE_TTL_MS) {
        hit.ad.destroy();
        nativeAdCache.delete(slot);
        return null;
    }
    return hit.ad;
}

// Oturum başına en fazla bu kadar native reklam isteği atılır (görünür slot sayısı kadar).
const NATIVE_MAX_REQUESTS_PER_SESSION = 10;
let nativeRequestCount = 0;
// Aynı slot için eşzamanlı tekrar isteği engellenir: ikinci çağıran mevcut isteği bekler.
const nativeInFlight = new Map<string, Promise<NativeAd | null>>();

function requestNativeAd(slot: string): Promise<NativeAd | null> {
    const cached = getCachedNativeAd(slot);
    if (cached) return Promise.resolve(cached);

    const pending = nativeInFlight.get(slot);
    if (pending) return pending;

    if (nativeRequestCount >= NATIVE_MAX_REQUESTS_PER_SESSION) {
        adLog("[NativeAd] oturum istek sınırı doldu, istek atılmadı:", slot);
        return Promise.resolve(null);
    }
    nativeRequestCount++;
    adStats.native.requested++;
    logStats(`native istendi (${slot})`);

    const request = (async (): Promise<NativeAd | null> => {
        if (!adsInitialized) await adsReadyPromise;
        adLog("[NativeAd] Yükleniyor... slot:", slot, "NATIVE_AD_UNIT_ID:", NATIVE_AD_UNIT_ID);
        try {
            const ad = await NativeAd.createForAdRequest(NATIVE_AD_UNIT_ID, {
                requestNonPersonalizedAdsOnly: false,
            });
            adLog("[NativeAd] ✅ Native ad yüklendi, slot:", slot);
            adStats.native.loaded++;
            logStats(`native LOADED (${slot})`);
            nativeAdCache.set(slot, { ad, at: Date.now() });
            return ad;
        } catch (err) {
            adLog("[NativeAd] ❌ Native ad yüklenemedi:", slot, JSON.stringify(err));
            adStats.native.error++;
            logStats(`native ERROR (${slot})`);
            return null;
        } finally {
            nativeInFlight.delete(slot);
        }
    })();

    nativeInFlight.set(slot, request);
    return request;
}

/**
 * @param slot     Reklam yuvası anahtarı (ekran + satır anahtarı; iki yerde aynı slot kullanılmaz)
 * @param visible  false iken istek atılmaz. Yalnızca ekrana gelen slot için istek gider.
 */
export function useNativeAd(slot: string = "default", visible: boolean = true) {
    const { isPremium, isLoading } = usePurchases();
    const [nativeAd, setNativeAd] = useState<NativeAd | null>(() => getCachedNativeAd(slot));

    useEffect(() => {
        // Premium durumu netleşmeden (RevenueCat yüklenirken isPremium geçici false) istek atma
        if (isLoading || isPremium || !visible) return;
        if (!nativeSeenVisible.has(slot)) {
            nativeSeenVisible.add(slot);
            adStats.native.visible++;
            logStats(`native slot görünür oldu (${slot})`);
        }

        let cancelled = false;
        requestNativeAd(slot).then((ad) => {
            if (!cancelled && ad) setNativeAd(ad);
        });
        return () => { cancelled = true; };
    }, [isPremium, isLoading, slot, visible]);

    return { nativeAd };
}

export function useAdManager() {
    const { isPremium, isLoading } = usePurchases();

    useEffect(() => {
        adLog("[AdManager] useEffect — isPremium:", isPremium, "isLoading:", isLoading);
        // Premium durumu netleşmeden interstitial yükleme (premium kullanıcıya boşuna istek gitmesin)
        if (isLoading) return;
        if (!isPremium) {
            // Kapanış sonrası ertelenmiş bir yükleme bekliyorsa ekran mount'u onu atlatmasın
            if (!reloadTimer) loadSharedAd();
        } else {
            adLog("[AdManager] Premium kullanıcı — interstitial yüklenmiyor");
        }
    }, [isPremium, isLoading]);

    /** BÜYÜK İŞLEM — Manuel tarama, toplu ekleme/silme */
    const showInterstitialAd = useCallback(async (): Promise<boolean> => {
        if (isPremium || isLoading) { adLog("[AdManager] showInterstitialAd: premium/yükleniyor, atlandı"); return false; }
        const now = Date.now();
        if (bigAdCount >= BIG_MAX_PER_SESSION) { adLog("[AdManager] showInterstitialAd: max session aşıldı"); return false; }
        if (now - bigLastShownAt < BIG_MIN_INTERVAL_MS) {
            const kalan = Math.round((BIG_MIN_INTERVAL_MS - (now - bigLastShownAt)) / 1000);
            adLog(`[AdManager] showInterstitialAd: interval bekliyor, ${kalan}sn kaldı`);
            return false;
        }
        const shown = await tryShowAd();
        if (shown) { bigAdCount++; bigLastShownAt = now; }
        adLog("[AdManager] showInterstitialAd sonuç:", shown);
        return shown;
    }, [isPremium, isLoading]);

    /** KÜÇÜK İŞLEM — Favori, kategori, tek ss */
    const showQuickAd = useCallback(async (): Promise<boolean> => {
        if (isPremium || isLoading) { adLog("[AdManager] showQuickAd: premium/yükleniyor, atlandı"); return false; }

        // Reklam hazır (ve bayat) değilse sayacı harcama
        if (!isAdFresh()) return false;

        // Her çağrıda değil, her N'inci "küçük işlem"de bir dene
        quickActionCounter++;
        if (quickActionCounter % QUICK_ACTION_THRESHOLD !== 0) {
            adLog(`[AdManager] showQuickAd: sayaç ${quickActionCounter}/${QUICK_ACTION_THRESHOLD}, atlandı`);
            return false;
        }

        const now = Date.now();
        if (smallAdCount >= SMALL_MAX_PER_SESSION) { adLog("[AdManager] showQuickAd: max session aşıldı"); return false; }
        if (now - smallLastShownAt < SMALL_MIN_INTERVAL_MS) {
            const kalan = Math.round((SMALL_MIN_INTERVAL_MS - (now - smallLastShownAt)) / 1000);
            adLog(`[AdManager] showQuickAd: interval bekliyor, ${kalan}sn kaldı`);
            return false;
        }
        const shown = await tryShowAd();
        if (shown) { smallAdCount++; smallLastShownAt = now; }
        adLog("[AdManager] showQuickAd sonuç:", shown);
        return shown;
    }, [isPremium, isLoading]);

    const canShowInterstitial = useCallback((): boolean => {
        if (isPremium || isLoading) return false;
        const now = Date.now();
        return isAdFresh() && bigAdCount < BIG_MAX_PER_SESSION && now - bigLastShownAt >= BIG_MIN_INTERVAL_MS;
    }, [isPremium, isLoading]);

    const canShowQuick = useCallback((): boolean => {
        if (isPremium || isLoading) return false;
        const now = Date.now();
        return isAdFresh() && smallAdCount < SMALL_MAX_PER_SESSION && now - smallLastShownAt >= SMALL_MIN_INTERVAL_MS;
    }, [isPremium, isLoading]);

    return { showInterstitialAd, showQuickAd, canShowInterstitial, canShowQuick };
}