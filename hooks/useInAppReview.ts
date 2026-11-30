import * as StoreReview from "expo-store-review";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ─── Sabitler ───────────────────────────────────────────────
const KEY_FAVORITE_COUNT = "snapzia_fav_count";      // toplam favori ekleme sayısı
const KEY_REVIEW_DONE = "snapzia_review_done";    // kullanıcı puanladı mı
const KEY_LAST_PROMPTED = "snapzia_review_last_ts"; // son gösterim tarihi (ms)

const FIRST_TRIGGER = 3;   // kaçıncı favoride ilk kez sor
const REPEAT_EVERY = 10;  // sonrasında her kaç favoride bir tekrar sor
const MIN_GAP_MS = 24 * 60 * 60 * 1000; // aynı günde tekrar gösterme (24 saat)

// ─── Ana fonksiyon ──────────────────────────────────────────
export async function onFavoriteAdded(): Promise<void> {
    try {
        // 1) Daha önce puanladıysa hiç devam etme
        const done = await AsyncStorage.getItem(KEY_REVIEW_DONE);
        if (done === "true") return;

        // 2) Favori sayacını artır
        const raw = await AsyncStorage.getItem(KEY_FAVORITE_COUNT);
        const count = raw ? parseInt(raw, 10) + 1 : 1;
        await AsyncStorage.setItem(KEY_FAVORITE_COUNT, String(count));

        // 3) Tetiklenme zamanı mı?
        //    - İlk tetik: tam FIRST_TRIGGER'da
        //    - Sonraki tetikler: (FIRST_TRIGGER + n * REPEAT_EVERY) adımlarında
        const isFirstTrigger = count === FIRST_TRIGGER;
        const isRepeatTrigger =
            count > FIRST_TRIGGER &&
            (count - FIRST_TRIGGER) % REPEAT_EVERY === 0;

        if (!isFirstTrigger && !isRepeatTrigger) return;

        // 4) Bugün zaten gösterdik mi?
        const lastTs = await AsyncStorage.getItem(KEY_LAST_PROMPTED);
        if (lastTs) {
            const elapsed = Date.now() - parseInt(lastTs, 10);
            if (elapsed < MIN_GAP_MS) return;
        }

        // 5) Cihaz in-app review'ı destekliyor mu?
        const available = await StoreReview.isAvailableAsync();
        if (!available) return;

        // 6) Dialog'u göster
        await StoreReview.requestReview();

        // 7) Son gösterim tarihini kaydet
        await AsyncStorage.setItem(KEY_LAST_PROMPTED, String(Date.now()));

        // 8) "Gösterildi" işaretle — Google'ın kendisi puanlayıp
        //    puanlamadığını bize bildirmiyor, bu yüzden dialog
        //    açıldıktan sonra bir daha sormayacağız.
        await AsyncStorage.setItem(KEY_REVIEW_DONE, "true");

    } catch (_) {
        // Review hatası uygulamayı etkilemesin, sessizce geç
    }
}