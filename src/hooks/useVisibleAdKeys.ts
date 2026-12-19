import { useCallback, useRef, useState } from "react";

// FlatList'te yalnızca ekrana gelmiş reklam satırlarının anahtarlarını tutar.
// Bir kez görünen reklam satırı görünür kalır (kaydırınca yeniden istek/yok olma olmaz).
// Kullanım: <FlatList onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig} />
//           <NativeAdCard slot={...} visible={visibleAdKeys.has(item.key)} />
export function useVisibleAdKeys() {
    const [visibleAdKeys, setVisibleAdKeys] = useState<Set<string>>(() => new Set());

    // FlatList bu iki değerin render'lar arasında SABİT kalmasını ister.
    const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 30 }).current;
    const onViewableItemsChanged = useRef(
        ({ viewableItems }: { viewableItems: { item: any; key?: string }[] }) => {
            const keys = viewableItems
                .filter((v) => v.item?.type === "ad")
                .map((v) => String(v.item.key));
            if (keys.length === 0) return;
            setVisibleAdKeys((prev) => {
                if (keys.every((k) => prev.has(k))) return prev;
                const next = new Set(prev);
                keys.forEach((k) => next.add(k));
                return next;
            });
        }
    ).current;

    return { visibleAdKeys, onViewableItemsChanged, viewabilityConfig };
}
