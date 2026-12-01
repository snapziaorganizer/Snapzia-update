/**
 * PaywallModal — "Reklamları Kaldır" bottom sheet
 *
 * Kullanım:
 *   <PaywallModal
 *     visible={paywallVisible}
 *     onClose={() => setPaywallVisible(false)}
 *     onPurchaseSuccess={() => { setPaywallVisible(false); }}
 *   />
 */

import React, { useState } from "react";
import {
    Modal,
    View,
    Text,
    Pressable,
    StyleSheet,
    ActivityIndicator,
    Alert,
    Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePurchases } from "../../hooks/usePurchases";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

type Props = {
    visible: boolean;
    onClose: () => void;
    onPurchaseSuccess?: () => void;
};

const FEATURES = [
    { icon: "ban-outline" as const, key: "paywall.feature1" },
    { icon: "flash-outline" as const, key: "paywall.feature2" },
    { icon: "heart-outline" as const, key: "paywall.feature3" },
    { icon: "shield-checkmark-outline" as const, key: "paywall.feature4" },
];

const PRIVACY_URL = "https://snapziaorganizer.github.io/SnapZia/";

export default function PaywallModal({ visible, onClose, onPurchaseSuccess }: Props) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { isPremium, isLoading, offering, purchase, restore } = usePurchases();

    const [busy, setBusy] = useState(false);

    // Ürün fiyatı (RevenueCat'ten gelir, yoksa fallback)
    const pkg = offering?.availablePackages[0];
    const priceString = pkg?.product.priceString ?? "—";
    const productTitle = pkg?.product.title ?? t("paywall.productTitle");

    const handlePurchase = async () => {
        setBusy(true);
        const result = await purchase();
        setBusy(false);

        if (result.success) {
            onPurchaseSuccess?.();
            Alert.alert(t("paywall.successTitle"), t("paywall.successBody"));
        } else if (result.error && result.error !== "cancelled") {
            Alert.alert(t("paywall.errorTitle"), t("paywall.errorBody"));
        }
    };

    const handleRestore = async () => {
        setBusy(true);
        const result = await restore();
        setBusy(false);

        if (result.restored) {
            onPurchaseSuccess?.();
            Alert.alert(t("paywall.restoreSuccessTitle"), t("paywall.restoreSuccessBody"));
        } else {
            Alert.alert(t("paywall.restoreNotFoundTitle"), t("paywall.restoreNotFoundBody"));
        }
    };

    return (
        <Modal
            transparent
            animationType="slide"
            visible={visible}
            onRequestClose={onClose}
        >
            <View style={pw.overlay}>
                <Pressable style={pw.backdrop} onPress={onClose} />

                <View style={[pw.sheet, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
                    {/* Handle */}
                    <View style={pw.handle} />

                    {/* Kapat butonu */}
                    <Pressable style={pw.closeBtn} onPress={onClose} hitSlop={12}>
                        <Ionicons name="close" size={20} color={fg("#9AA0A6")} />
                    </Pressable>

                    {/* İkon + Başlık */}
                    <View style={pw.heroWrap}>
                        <View style={pw.heroIcon}>
                            <Ionicons name="sparkles" size={28} color={fg("#2F80ED")} />
                        </View>
                        <Text style={pw.heroTitle}>{t("paywall.title")}</Text>
                        <Text style={pw.heroSubtitle}>{t("paywall.subtitle")}</Text>
                    </View>

                    {/* Özellikler */}
                    <View style={pw.features}>
                        {FEATURES.map((f) => (
                            <View key={f.key} style={pw.featureRow}>
                                <View style={pw.featureIconWrap}>
                                    <Ionicons name={f.icon} size={17} color={fg("#2F80ED")} />
                                </View>
                                <Text style={pw.featureText}>{t(f.key)}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Satın Al butonu */}
                    {isPremium ? (
                        <View style={pw.alreadyPremiumWrap}>
                            <Ionicons name="checkmark-circle" size={20} color={fg("#16A34A")} />
                            <Text style={pw.alreadyPremiumText}>{t("paywall.alreadyPremium")}</Text>
                        </View>
                    ) : (
                        <>
                            <Pressable
                                style={({ pressed }) => [pw.buyBtn, (busy || isLoading) && pw.buyBtnDisabled, pressed && pw.buyBtnPressed]}
                                onPress={handlePurchase}
                                disabled={busy || isLoading}
                            >
                                {busy || isLoading ? (
                                    <ActivityIndicator color="#fff" size="small" />
                                ) : (
                                    <Text style={pw.buyBtnText}>
                                        {t("paywall.buyButton")} · {priceString}
                                    </Text>
                                )}
                            </Pressable>

                            {/* Restore */}
                            <Pressable
                                style={pw.restoreBtn}
                                onPress={handleRestore}
                                disabled={busy || isLoading}
                            >
                                <Text style={pw.restoreBtnText}>{t("paywall.restoreButton")}</Text>
                            </Pressable>
                        </>
                    )}

                    {/* Küçük dipnot */}
                    <Text style={pw.note}>{t("paywall.note")}</Text>

                    {/* ToS / Privacy linkleri — Apple App Review gereksinimi */}
                    <View style={pw.legalRow}>
                        <Pressable onPress={() => Linking.openURL(PRIVACY_URL)}>
                            <Text style={pw.legalLink}>{t("paywall.privacyPolicy")}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const pw = themed({
    overlay: {
        flex: 1,
        justifyContent: "flex-end",
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.45)",
    },
    sheet: {
        backgroundColor: "#fff",
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        paddingHorizontal: 20,
        paddingTop: 12,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 16,
        elevation: 16,
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: "#E0E0E0",
        alignSelf: "center",
        marginBottom: 12,
    },
    closeBtn: {
        position: "absolute",
        top: 20,
        right: 20,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10,
    },

    // Hero
    heroWrap: {
        alignItems: "center",
        paddingTop: 8,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: "#EEF0F3",
        marginBottom: 16,
    },
    heroIcon: {
        width: 60,
        height: 60,
        borderRadius: 20,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 14,
    },
    heroTitle: {
        fontSize: 18,
        fontWeight: "900",
        color: "#111",
        textAlign: "center",
        marginBottom: 6,
    },
    heroSubtitle: {
        fontSize: 13,
        color: "#6B7280",
        fontWeight: "600",
        textAlign: "center",
        lineHeight: 19,
        paddingHorizontal: 12,
    },

    // Özellikler
    features: {
        gap: 10,
        marginBottom: 22,
    },
    featureRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    featureIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 11,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    featureText: {
        fontSize: 13,
        fontWeight: "700",
        color: "#111",
        flex: 1,
    },

    // Satın al
    buyBtn: {
        height: 52,
        borderRadius: 16,
        backgroundColor: "#2F80ED",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 10,
        shadowColor: "#2F80ED",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 4,
    },
    buyBtnDisabled: { opacity: 0.6 },
    buyBtnPressed: { opacity: 0.85 },
    buyBtnText: {
        fontSize: 15,
        fontWeight: "800",
        color: "#fff",
    },

    // Restore
    restoreBtn: {
        height: 42,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 4,
    },
    restoreBtnText: {
        fontSize: 13,
        fontWeight: "600",
        color: "#6B7280",
    },

    // Already premium
    alreadyPremiumWrap: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        height: 52,
        borderRadius: 16,
        backgroundColor: "#F0FDF4",
        borderWidth: 1,
        borderColor: "#BBF7D0",
        marginBottom: 10,
    },
    alreadyPremiumText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#16A34A",
    },

    // Dipnot
    note: {
        fontSize: 11,
        color: "#9AA0A6",
        textAlign: "center",
        lineHeight: 15,
        fontWeight: "500",
    },

    // Yasal linkler
    legalRow: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 8,
        marginTop: 10,
    },
    legalLink: {
        fontSize: 11,
        color: "#9AA0A6",
        fontWeight: "600",
        textDecorationLine: "underline",
    },
    legalDivider: {
        fontSize: 11,
        color: "#D1D5DB",
    },
});