import { useMemo } from "react";
import { t as translate } from "./i18n";
import { useLanguage } from "./LanguageProvider";

export function useTranslation() {
    const { language } = useLanguage();

    const t = useMemo(() => {
        return (key: string, vars?: Record<string, string | number>) =>
            translate(language, key, vars);
    }, [language]);

    return { t, language };
}