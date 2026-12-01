import { createContext, useContext, useMemo, useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ScreenshotItem } from "../data/mockScreenshots";
import { rebaseItem } from "../utils/assetUri";

type FavoritesContextValue = {
    favorites: ScreenshotItem[];
    addFavorite: (item: ScreenshotItem) => void;
    removeFavorite: (id: string) => void;
    isFavorite: (id: string) => boolean;

    // NEW
    clearFavorites: () => void;
};

const STORAGE_KEY = "favorites:v1";
const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
    const [favorites, setFavorites] = useState<ScreenshotItem[]>([]);
    const [hydrated, setHydrated] = useState(false);

    // load once
    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const raw = await AsyncStorage.getItem(STORAGE_KEY);
                if (!raw) return;

                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    const restored = (parsed.filter(Boolean) as ScreenshotItem[]).map(rebaseItem);
                    if (!cancelled) setFavorites(restored);
                }
            } catch {
                // ignore
            } finally {
                if (!cancelled) setHydrated(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    // save on change (after hydration)
    useEffect(() => {
        if (!hydrated) return;

        (async () => {
            try {
                await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
            } catch {
                // ignore
            }
        })();
    }, [favorites, hydrated]);

    const favoriteIdSet = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

    const addFavorite = (item: ScreenshotItem) => {
        setFavorites((prev) => (prev.some((f) => f.id === item.id) ? prev : [item, ...prev]));
    };

    const removeFavorite = (id: string) => {
        setFavorites((prev) => prev.filter((f) => f.id !== id));
    };

    const clearFavorites = () => {
        setFavorites([]);
    };

    const isFavorite = (id: string) => favoriteIdSet.has(id);

    const value = useMemo(
        () => ({ favorites, addFavorite, removeFavorite, isFavorite, clearFavorites }),
        [favorites, favoriteIdSet]
    );

    return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
    const ctx = useContext(FavoritesContext);
    if (!ctx) throw new Error("useFavorites must be used within FavoritesProvider");
    return ctx;
}