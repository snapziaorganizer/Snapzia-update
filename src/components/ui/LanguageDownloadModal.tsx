import React, { useState, useRef, useEffect } from "react";
import { Modal, View, Text, Pressable, Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

// ML Kit'in desteklediği tüm 59 dil (BCP-47 kodları)
const LANG_DISPLAY_NAME: Record<string, string> = {
    // Nüfusu yüksek / öncelikli ülkeler
    zh: "Chinese",
    hi: "Hindi",
    bn: "Bengali",        // Bangladeş, Hindistan
    ur: "Urdu",          // Pakistan
    id: "Indonesian",
    vi: "Vietnamese",
    th: "Thai",
    ms: "Malay",
    tl: "Filipino",
    ta: "Tamil",         // Hindistan, Sri Lanka
    te: "Telugu",        // Hindistan
    mr: "Marathi",         // Hindistan
    kn: "Kannada",       // Hindistan
    gu: "Gujarati",       // Hindistan
    sw: "Swahili",         // Doğu Afrika
    ar: "Arabic",
    fa: "Persian",          // İran
    // Avrupa
    es: "Spanish",
    pt: "Portuguese",
    fr: "French",
    de: "German",
    it: "Italian",
    ru: "Russian",
    uk: "Ukrainian",
    pl: "Polish",
    nl: "Dutch",
    sv: "Swedish",
    da: "Danish",
    fi: "Finnish",
    no: "Norwegian",
    cs: "Czech",
    ro: "Romanian",
    hu: "Hungarian",
    el: "Greek",
    bg: "Bulgarian",
    hr: "Croatian",
    sk: "Slovak",
    sl: "Slovenian",
    lt: "Lithuanian",
    lv: "Latvian",
    et: "Estonian",
    be: "Belarusian",
    mk: "Macedonian",
    sq: "Albanian",
    ca: "Catalan",
    gl: "Galician",
    af: "Afrikaans",
    cy: "Welsh",
    ga: "Irish",
    mt: "Maltese",
    is: "Icelandic",
    eo: "Esperanto",
    ht: "Haitian Creole",
    // Asya
    ja: "Japanese",
    ko: "Korean",
    ka: "Georgian",
    he: "Hebrew",
};

type PendingRequest = { lang: string; resolve: (v: boolean) => void };
export let _setPending: ((r: PendingRequest | null) => void) | null = null;

export default function LanguagePackModal() {
    const { t } = useTranslation();
    const [pending, setPending] = useState<PendingRequest | null>(null);
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        _setPending = setPending;
        return () => { _setPending = null; };
    }, []);

    useEffect(() => {
        if (pending) {
            scaleAnim.setValue(0.85);
            opacityAnim.setValue(0);
            Animated.parallel([
                Animated.spring(scaleAnim, { toValue: 1, damping: 18, stiffness: 200, useNativeDriver: true }),
                Animated.timing(opacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
            ]).start();
        }
    }, [pending]);

    const dismiss = (accepted: boolean) => {
        pending?.resolve(accepted);
        setPending(null);
    };

    const langName = LANG_DISPLAY_NAME[pending?.lang ?? ""] ?? (pending?.lang ?? "").toUpperCase();

    return (
        <Modal transparent animationType="none" visible={!!pending} onRequestClose={() => dismiss(false)}>
            <Pressable style={s.overlay} onPress={() => dismiss(false)}>
                <Animated.View style={[s.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <View style={s.iconWrap}>
                            <Ionicons name="language-outline" size={26} color={fg("#2F80ED")} />
                        </View>
                        <Text style={s.title}>{t("languagePack.title")}</Text>
                        <Text style={s.body}>
                            <Text style={s.langName}>{langName}</Text>
                            {" · "}{t("languagePack.body")}
                        </Text>
                        <View style={s.btnRow}>
                            <Pressable
                                style={({ pressed }) => [s.btn, s.btnCancel, pressed && s.btnPressed]}
                                onPress={() => dismiss(false)}
                            >
                                <Text style={s.btnCancelText}>{t("languagePack.later")}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [s.btn, s.btnPrimary, pressed && s.btnPressed]}
                                onPress={() => dismiss(true)}
                            >
                                <Text style={s.btnPrimaryText}>{t("languagePack.download")}</Text>
                            </Pressable>
                        </View>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const s = themed({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.45)",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
    },
    card: {
        width: "100%",
        backgroundColor: "#fff",
        borderRadius: 22,
        padding: 24,
        alignItems: "center",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 24,
        elevation: 12,
    },
    iconWrap: {
        width: 58,
        height: 58,
        borderRadius: 18,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
        alignSelf: "center",
    },
    title: {
        fontSize: 16,
        fontWeight: "800",
        color: "#111",
        textAlign: "center",
        marginBottom: 8,
    },
    body: {
        fontSize: 13,
        color: "#6B7280",
        fontWeight: "500",
        textAlign: "center",
        marginBottom: 24,
    },
    langName: {
        color: "#2F80ED",
        fontWeight: "700",
    },
    btnRow: {
        flexDirection: "row",
        gap: 10,
        width: "100%",
    },
    btn: {
        flex: 1,
        height: 46,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
    },
    btnPressed: { opacity: 0.75 },
    btnCancel: {
        backgroundColor: "#F7F8FA",
        borderWidth: 0.5,
        borderColor: "#E5E7EB",
    },
    btnPrimary: {
        backgroundColor: "#111",
    },
    btnCancelText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#374151",
    },
    btnPrimaryText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#fff",
    },
});