/**
 * usePurchases — RevenueCat satın alma yöneticisi
 *
 * Kullanım:
 *   const { isPremium, purchase, restore, isLoading } = usePurchases();
 *
 * RevenueCat dashboard'da:
 *   - Entitlement ID: "premium"
 *   - Product ID: "snapzia_premium" (Google Play'de tanımlayacağın ID)
 *   - Offering ID: "default"
 */

import { useEffect, useState, useCallback } from "react";
import Purchases, {
    LOG_LEVEL,
    PurchasesOffering,
    CustomerInfo,
} from "react-native-purchases";
import { Platform } from "react-native";

// ── RevenueCat API Key'leri ──────────────────────────────────────────────────
// Google Play Console'dan aldıktan sonra buraya yazarsın
const REVENUECAT_ANDROID_KEY = "goog_fPXbueKyeYbdeENETaMkxPiaxbE";
// iOS App Store için (varsa)
const REVENUECAT_IOS_KEY = "YOUR_REVENUECAT_IOS_API_KEY";

// RevenueCat dashboard'da tanımladığın entitlement ID
const ENTITLEMENT_ID = "premium";

// ── Singleton init ───────────────────────────────────────────────────────────
let isConfigured = false;

// iOS anahtari girilene kadar RevenueCat iOS'ta hic cagrilmaz.
const purchasesAvailable =
    Platform.OS !== "ios" || !REVENUECAT_IOS_KEY.startsWith("YOUR_");

function configureRevenueCat() {
    if (!purchasesAvailable) return;
    if (isConfigured) return;
    isConfigured = true;

    if (__DEV__) {
        Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    }

    const apiKey =
        Platform.OS === "ios" ? REVENUECAT_IOS_KEY : REVENUECAT_ANDROID_KEY;

    Purchases.configure({ apiKey });
}

// ── Helper: entitlement kontrolü ────────────────────────────────────────────
function checkPremium(info: CustomerInfo): boolean {
    return (
        typeof info.entitlements.active[ENTITLEMENT_ID] !== "undefined"
    );
}

// ── Paylaşılan durum ─────────────────────────────────────────────────────────
// usePurchases her ekranda ve her reklam kartında çağrılıyor. Her çağrı kendi başına
// getCustomerInfo/getOfferings atmasın diye ilk sonuç paylaşılır; sonradan mount olan
// bileşenler "yükleniyor" beklemeden bilinen durumla başlar.
const known: { isPremium: boolean; offering: PurchasesOffering | null; ready: boolean } = {
    isPremium: false,
    offering: null,
    ready: false,
};
let sharedInit: Promise<void> | null = null;

function initSharedState(): Promise<void> {
    if (!sharedInit) {
        sharedInit = (async () => {
            try {
                const [info, offerings] = await Promise.all([
                    Purchases.getCustomerInfo(),
                    Purchases.getOfferings(),
                ]);
                known.isPremium = checkPremium(info);
                known.offering = offerings.current ?? null;
            } catch (e) {
                // Sessizce geç; isPremium false kalır
            } finally {
                known.ready = true;
            }
        })();
    }
    return sharedInit;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export type PurchaseState = {
    isPremium: boolean;
    isLoading: boolean;
    offering: PurchasesOffering | null;
    purchase: () => Promise<{ success: boolean; error?: string }>;
    restore: () => Promise<{ success: boolean; restored: boolean; error?: string }>;
    refresh: () => Promise<void>;
};

export function usePurchases(): PurchaseState {
    const [isPremium, setIsPremiumState] = useState(known.isPremium);
    const [isLoading, setIsLoading] = useState(!known.ready);
    const [offering, setOffering] = useState<PurchasesOffering | null>(known.offering);

    const setIsPremium = useCallback((value: boolean) => {
        known.isPremium = value;
        setIsPremiumState(value);
    }, []);

    // Başlangıç: configure + müşteri bilgisi + offering yükle
    useEffect(() => {
        configureRevenueCat();
        if (!purchasesAvailable) {
            setIsLoading(false);
            return;
        }

        let cancelled = false;

        initSharedState().then(() => {
            if (cancelled) return;
            setIsPremiumState(known.isPremium);
            setOffering(known.offering);
            setIsLoading(false);
        });

        // Müşteri bilgisi değiştiğinde (restore, webhook vs.) güncelle
        const listener = (info: CustomerInfo) => {
            if (!cancelled) setIsPremium(checkPremium(info));
        };
        Purchases.addCustomerInfoUpdateListener(listener);

        return () => {
            cancelled = true;
            Purchases.removeCustomerInfoUpdateListener(listener);
        };
    }, []);

    // Satın al
    const purchase = useCallback(async () => {
        if (!offering) return { success: false, error: "no_offering" };

        // İlk package'ı al (tek ürün varsayımı)
        const pkg = offering.availablePackages.find(
            p => p.packageType === "LIFETIME"
        ) ?? offering.availablePackages[0];
        if (!pkg) return { success: false, error: "no_package" };

        try {
            setIsLoading(true);
            const { customerInfo } = await Purchases.purchasePackage(pkg);
            const success = checkPremium(customerInfo);
            setIsPremium(success);
            return { success };
        } catch (e: any) {
            if (e?.userCancelled) return { success: false, error: "cancelled" };
            return { success: false, error: e?.message ?? "unknown" };
        } finally {
            setIsLoading(false);
        }
    }, [offering, setIsPremium]);

    // Satın almaları geri yükle
    const restore = useCallback(async () => {
        if (!purchasesAvailable) return { success: false, restored: false, error: "unavailable" };
        try {
            setIsLoading(true);
            const info = await Purchases.restorePurchases();
            const restored = checkPremium(info);
            setIsPremium(restored);
            return { success: true, restored };
        } catch (e: any) {
            return { success: false, restored: false, error: e?.message ?? "unknown" };
        } finally {
            setIsLoading(false);
        }
    }, [setIsPremium]);

    // Manuel yenile
    const refresh = useCallback(async () => {
        if (!purchasesAvailable) return;
        try {
            const info = await Purchases.getCustomerInfo();
            setIsPremium(checkPremium(info));
        } catch { }
    }, [setIsPremium]);

    return { isPremium, isLoading, offering, purchase, restore, refresh };
}