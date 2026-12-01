import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Language } from "./i18n";
import { getStoredLanguage, setStoredLanguage } from "../storage/settings";

type LanguageContextValue = {
    language: Language;
    setLanguage: (lang: Language) => void;
    ready: boolean;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
    const [language, setLanguageState] = useState<Language>("en"); // default EN
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const stored = await getStoredLanguage();
                if (!cancelled && stored) setLanguageState(stored);
            } finally {
                if (!cancelled) setReady(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    const setLanguage = (lang: Language) => {
        setLanguageState(lang);
        void setStoredLanguage(lang);
    };

    const value = useMemo(() => ({ language, setLanguage, ready }), [language, ready]);

    return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
    const ctx = useContext(LanguageContext);
    if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
    return ctx;
}