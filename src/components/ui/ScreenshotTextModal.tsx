import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Modal, Pressable, ScrollView, ActivityIndicator, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import MlkitOcr from "rn-mlkit-ocr";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

type Props = {
    visible: boolean;
    uri: string;
    fallbackText?: string;
    onClose: () => void;
};

const H_PADDING = 16;

// ── Metinden link / e-posta / IBAN / telefon yakalama ───────────────────────
type EntityType = "url" | "email" | "phone" | "iban";
type Entity = {
    type: EntityType;
    display: string; // listede görünen
    value: string; // açma işlemi için (url, mailto/tel gövdesi)
    copy: string; // kopyalanan
};

const ENTITY_ICON: Record<EntityType, keyof typeof Ionicons.glyphMap> = {
    url: "link-outline",
    email: "mail-outline",
    phone: "call-outline",
    iban: "card-outline",
};

// IBAN mod-97 doğrulaması: OCR hatalarından doğan sahte eşleşmeleri eler
function ibanValid(raw: string): boolean {
    const iban = raw.replace(/\s/g, "").toUpperCase();
    if (iban.length < 15 || iban.length > 34) return false;
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    let rem = 0;
    for (const ch of rearranged) {
        const code = ch.charCodeAt(0);
        let digits: string;
        if (code >= 48 && code <= 57) digits = ch;
        else if (code >= 65 && code <= 90) digits = String(code - 55);
        else return false;
        for (const d of digits) rem = (rem * 10 + Number(d)) % 97;
    }
    return rem === 1;
}

function detectEntities(source: string): Entity[] {
    if (!source) return [];

    let work = source; // bulunanlar boşlukla maskelenir, böylece aynı yer iki kez eşleşmez
    const out: Entity[] = [];
    const seen = new Set<string>();
    const add = (e: Entity) => {
        const key = e.type + e.copy.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        out.push(e);
    };

    // E-posta
    work = work.replace(/[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi, (m) => {
        add({ type: "email", display: m, value: m, copy: m });
        return " ".repeat(m.length);
    });

    // IBAN (arkasındaki kelimeyi yutmuşsa sondan token atarak doğrula)
    work = work.replace(
        /\b[A-Za-z]{2}\d{2}(?: ?[A-Za-z0-9]{4}){2,7}(?: ?[A-Za-z0-9]{1,3})?\b/g,
        (m) => {
            const tokens = m.split(" ");
            for (let n = tokens.length; n >= 1; n--) {
                const prefix = tokens.slice(0, n).join(" ");
                if (ibanValid(prefix)) {
                    const compact = prefix.replace(/\s/g, "").toUpperCase();
                    add({
                        type: "iban",
                        display: compact.replace(/(.{4})/g, "$1 ").trim(),
                        value: compact,
                        copy: compact,
                    });
                    return " ".repeat(prefix.length) + m.slice(prefix.length);
                }
            }
            return m;
        }
    );

    // Link (şemalı, www. veya yaygın uzantılı çıplak alan adı)
    work = work.replace(
        /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co|app|dev|me|info|biz|edu|gov|ly|gl|tr)(?:\/[^\s<>"']*)?(?![a-z0-9@])/gi,
        (m) => {
            const clean = m.replace(/[.,;:!?)\]]+$/, "");
            if (clean.length > 3) add({ type: "url", display: clean, value: clean, copy: clean });
            return " ".repeat(m.length);
        }
    );

    // Telefon: + veya 0 ile başlayan, 10–14 haneli (TC kimlik no gibi 11 haneli sayılar 0 ile başlamaz)
    work.replace(/(^|[^\d+])(\+?\(?\d[\d \t().-]{8,16}\d)(?!\d)/g, (full, _pre: string, num: string) => {
        const digits = num.replace(/\D/g, "");
        const startsOk = num.startsWith("+") || num.startsWith("(0") || digits.startsWith("0");
        const looksLikeDate = /\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2,4}/.test(num);
        if (!startsOk || looksLikeDate || digits.length < 10 || digits.length > 14) return full;
        const display = num.trim();
        add({
            type: "phone",
            display,
            value: (num.startsWith("+") ? "+" : "") + digits,
            copy: display,
        });
        return full;
    });

    return out;
}

export default function ScreenshotTextModal({ visible, uri, fallbackText, onClose }: Props) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

    const [loading, setLoading] = useState(false);
    const [loadedUri, setLoadedUri] = useState<string | null>(null);
    const [text, setText] = useState("");
    const [toast, setToast] = useState<string | null>(null);
    const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const entities = useMemo(() => detectEntities(text), [text]);

    // Modal açılınca bu uri için bir kez OCR çalışır; başarısız olursa kayıtlı metne düşer
    useEffect(() => {
        if (!visible || !uri || loadedUri === uri) return;
        let cancelled = false;

        (async () => {
            setLoading(true);
            let result = (fallbackText ?? "").trim();
            try {
                const res: any = await MlkitOcr.recognizeText(uri);
                result = (res?.text ?? result).trim();
            } catch {
                // OCR başarısızsa kayıtlı metinle devam et
            }
            if (cancelled) return;
            setText(result);
            setLoadedUri(uri);
            setLoading(false);
        })();

        return () => {
            cancelled = true;
        };
    }, [visible, uri, loadedUri, fallbackText]);

    useEffect(() => {
        return () => {
            if (toastTimer.current) clearTimeout(toastTimer.current);
        };
    }, []);

    const copyValue = async (value: string) => {
        if (!value) return;
        await Clipboard.setStringAsync(value);
        setToast(t("screenshotDetail.copied"));
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(null), 1400);
    };

    const copyAll = () => copyValue(text);

    const openEntity = async (e: Entity) => {
        if (e.type === "iban") {
            copyValue(e.copy);
            return;
        }
        const url =
            e.type === "email"
                ? `mailto:${e.value}`
                : e.type === "phone"
                ? `tel:${e.value}`
                : /^https?:\/\//i.test(e.value)
                ? e.value
                : `https://${e.value}`;
        try {
            await Linking.openURL(url);
        } catch {
            // açılamazsa kopyala
            copyValue(e.copy);
        }
    };

    const ready = !loading && loadedUri === uri;
    const noText = ready && !text;

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: Math.max(24, insets.top + 8) }]}>
                <View style={styles.topBar}>
                    <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={10}>
                        <Ionicons name="close" size={22} color={fg("#111")} />
                    </Pressable>
                    <Text style={styles.topTitle}>{t("screenshotDetail.copyTextTitle")}</Text>
                    <View style={styles.iconBtnPlaceholder} />
                </View>

                {!ready ? (
                    <View style={styles.center}>
                        <ActivityIndicator />
                    </View>
                ) : noText ? (
                    <View style={styles.center}>
                        <Ionicons name="text-outline" size={44} color={fg("#D1D5DB")} />
                        <Text style={styles.emptyText}>{t("screenshotDetail.noTextFound")}</Text>
                    </View>
                ) : (
                    <ScrollView
                        contentContainerStyle={{ paddingHorizontal: H_PADDING, paddingBottom: insets.bottom + 90 }}
                        showsVerticalScrollIndicator={false}
                    >
                        {entities.length > 0 && (
                            <View style={styles.entityWrap}>
                                <Text style={styles.sectionLabel}>{t("screenshotDetail.foundItems")}</Text>
                                {entities.map((e) => (
                                    <Pressable key={e.type + e.copy} style={styles.entityRow} onPress={() => openEntity(e)}>
                                        <View style={styles.entityIcon}>
                                            <Ionicons name={ENTITY_ICON[e.type]} size={16} color={fg("#2F80ED")} />
                                        </View>
                                        <Text style={styles.entityText} numberOfLines={1}>
                                            {e.display}
                                        </Text>
                                        <Pressable onPress={() => copyValue(e.copy)} hitSlop={8} style={styles.entityCopy}>
                                            <Ionicons name="copy-outline" size={16} color={fg("#6B7280")} />
                                        </Pressable>
                                    </Pressable>
                                ))}
                            </View>
                        )}

                        <Text selectable style={styles.fullText}>
                            {text}
                        </Text>
                    </ScrollView>
                )}

                {ready && !noText && (
                    <View style={[styles.bottomBar, { paddingBottom: Math.max(12, insets.bottom) }]}>
                        <Pressable style={styles.copyBtn} onPress={copyAll}>
                            <Ionicons name="copy-outline" size={18} color="#fff" />
                            <Text style={styles.copyBtnText}>{t("screenshotDetail.copyAll")}</Text>
                        </Pressable>
                    </View>
                )}

                {!!toast && (
                    <View style={[styles.toast, { bottom: Math.max(12, insets.bottom) + 70 }]} pointerEvents="none">
                        <Ionicons name="checkmark-circle" size={16} color="#fff" />
                        <Text style={styles.toastText}>{toast}</Text>
                    </View>
                )}
            </View>
        </Modal>
    );
}

const styles = themed({
    container: { flex: 1, backgroundColor: "#fff" },

    topBar: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: H_PADDING,
        marginBottom: 12,
    },
    topTitle: { fontSize: 16, fontWeight: "800", color: "#111" },
    iconBtn: {
        width: 38,
        height: 38,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    iconBtnPlaceholder: { width: 38, height: 38 },

    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 40 },
    emptyText: { fontSize: 13, color: "#9AA0A6", textAlign: "center", lineHeight: 20 },

    entityWrap: { marginBottom: 16, gap: 8 },
    sectionLabel: { fontSize: 12, fontWeight: "900", color: "#6B7280", marginBottom: 2 },
    entityRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 48,
        borderRadius: 14,
        paddingHorizontal: 10,
        backgroundColor: "#F7F8FA",
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    entityIcon: {
        width: 30,
        height: 30,
        borderRadius: 10,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    entityText: { flex: 1, fontSize: 14, fontWeight: "700", color: "#111" },
    entityCopy: { padding: 6 },

    fullText: { fontSize: 15, lineHeight: 23, color: "#1F2937", fontWeight: "500" },

    bottomBar: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: H_PADDING,
        paddingTop: 10,
        backgroundColor: "#fff",
        borderTopWidth: 1,
        borderTopColor: "#EEF0F3",
    },
    copyBtn: {
        height: 48,
        borderRadius: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: "#2F80ED",
    },
    copyBtnText: { color: "#fff", fontWeight: "900", fontSize: 14 },

    toast: {
        position: "absolute",
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: "rgba(17,17,17,0.9)",
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 999,
    },
    toastText: { color: "#fff", fontWeight: "800", fontSize: 13 },
});