import React, { useState, useMemo, useRef, useEffect } from "react";
import {
    View,
    Text,
    FlatList,
    Pressable,
    Modal,
    Animated,
    Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BannerAd, BannerAdSize, TestIds } from "react-native-google-mobile-ads";
import { useReminders } from "../src/store/useReminders";
import { useFolders } from "../src/store/folders";
import { useTranslation } from "../src/i18n/useTranslation";
import NativeAdCard from "../src/components/list/NativeAdCard";
import { useVisibleAdKeys } from "../src/hooks/useVisibleAdKeys";
import { injectAds } from "../src/utils/injectAds";
import type { ReminderItem } from "../src/store/reminderStore";
import AssetImage from "../src/components/ui/AssetImage";
import { fg, themed } from "../src/theme/theme";

const BANNER_AD_UNIT_ID = __DEV__
    ? TestIds.BANNER
    : Platform.select({
        ios: "ca-app-pub-4166860490841357/6820129561",
        default: "ca-app-pub-4166860490841357/8217671443",
    })!;

type Tab = "active" | "history";

export default function RemindersScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { t } = useTranslation();
    const { reminders, cancelReminder, removeReminder, isPremium } = useReminders();
    const { secretHiddenIds } = useFolders();
    const [activeTab, setActiveTab] = useState<Tab>("active");
    const [cancelTarget, setCancelTarget] = useState<{ item: ReminderItem; mode: "cancel" | "delete" } | null>(null);

    const now = Date.now();
    const cutoff30 = now - 30 * 24 * 60 * 60 * 1000;

    const activeList = useMemo(
        () =>
            reminders
                .filter((r) => !r.completedAt && r.dueDate > now)
                .sort((a, b) => a.dueDate - b.dueDate),
        [reminders]
    );

    const historyList = useMemo(
        () =>
            reminders
                .filter((r) => r.completedAt && r.completedAt > cutoff30)
                .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
        [reminders]
    );

    const handleCancel = (item: ReminderItem) => setCancelTarget({ item, mode: "cancel" });
    const handleDelete = (item: ReminderItem) => setCancelTarget({ item, mode: "delete" });

    const confirmCancel = () => {
        if (cancelTarget) {
            if (cancelTarget.mode === "delete") removeReminder(cancelTarget.item.id);
            else cancelReminder(cancelTarget.item.id);
        }
        setCancelTarget(null);
    };

    const isHistory = activeTab === "history";
    const currentList = isHistory ? historyList : activeList;

    // numColumns=1, adEveryNRows=3 → her 3 reminder'dan sonra native ad (premium'da reklam yok)
    // Aktif/geçmiş sekmelerinin reklam anahtarları karışmasın (görünürlük ve slot sekmeye özel)
    const listWithAds = useMemo(
        () =>
            injectAds(currentList, 1, isPremium ? 0 : 3).map((r) =>
                r.type === "ad" ? { ...r, key: `${isHistory ? "h" : "a"}_${r.key}` } : r
            ),
        [currentList, isPremium, isHistory]
    );
    const { visibleAdKeys, onViewableItemsChanged, viewabilityConfig } = useVisibleAdKeys();

    const renderItem = ({ item }: { item: any }) => {
        if (item.type === "ad") return <NativeAdCard slot={`rem_${item.key}`} visible={visibleAdKeys.has(item.key)} />;

        const reminder: ReminderItem = item.items[0];
        if (!reminder) return null;
        const hidden = secretHiddenIds.has(reminder.screenshotId);

        const date = new Date(
            isHistory ? (reminder.completedAt ?? reminder.dueDate) : reminder.dueDate
        );
        const formattedDate = date.toLocaleDateString(undefined, {
            day: "2-digit", month: "long", year: "numeric",
        });
        const formattedTime = date.toLocaleTimeString(undefined, {
            hour: "2-digit", minute: "2-digit",
        });

        return (
            <Pressable
                style={[styles.card, isHistory && styles.cardHistory]}
                onPress={() => router.push(`/screenshot/${reminder.screenshotId}`)}
            >
                {hidden ? (
                    <View style={[styles.thumbnail, { alignItems: "center", justifyContent: "center" }]}>
                        <Ionicons name="lock-closed" size={22} color={fg("#7C3AED")} />
                    </View>
                ) : (
                    <AssetImage
                        source={{ uri: reminder.screenshotUri }}
                        style={styles.thumbnail}
                        resizeMode="cover"
                    />
                )}
                <View style={styles.cardBody}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                        {hidden ? t("folders.secretFolder") : reminder.title}
                    </Text>
                    <View style={styles.dateRow}>
                        <Ionicons
                            name={isHistory ? "checkmark-circle-outline" : "alarm-outline"}
                            size={13}
                            color={isHistory ? fg("#6B7280") : fg("#7C3AED")}
                        />
                        <Text style={styles.dateText}>{formattedDate}</Text>
                        <Text style={styles.dateDot}>·</Text>
                        <Text style={styles.dateText}>{formattedTime}</Text>
                    </View>
                </View>
                <Pressable
                    style={styles.cancelBtn}
                    onPress={() => (isHistory ? handleDelete(reminder) : handleCancel(reminder))}
                    hitSlop={8}
                >
                    <Ionicons name={isHistory ? "trash-outline" : "close"} size={16} color={fg("#B42318")} />
                </Pressable>
            </Pressable>
        );
    };

    return (
        <View style={[styles.container, { paddingTop: Math.max(44, insets.top + 8) }]}>
            {/* Header */}
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={10}>
                    <Ionicons name="chevron-back" size={22} color={fg("#111")} />
                </Pressable>
                <Text style={styles.topTitle}>{t("reminders.screenTitle")}</Text>
                <View style={styles.iconBtnPlaceholder} />
            </View>

            {/* Sekmeler */}
            <View style={styles.tabRow}>
                <Pressable
                    style={[styles.tab, activeTab === "active" && styles.tabActive]}
                    onPress={() => setActiveTab("active")}
                >
                    <Text style={[styles.tabText, activeTab === "active" && styles.tabTextActive]}>
                        {t("reminders.tabActive")}
                    </Text>
                    {activeList.length > 0 && (
                        <View style={[styles.tabBadge, activeTab === "active" && styles.tabBadgeActive]}>
                            <Text style={[styles.tabBadgeText, activeTab === "active" && styles.tabBadgeTextActive]}>
                                {activeList.length}
                            </Text>
                        </View>
                    )}
                </Pressable>
                <Pressable
                    style={[styles.tab, activeTab === "history" && styles.tabActive]}
                    onPress={() => setActiveTab("history")}
                >
                    <Text style={[styles.tabText, activeTab === "history" && styles.tabTextActive]}>
                        {t("reminders.tabHistory")}
                    </Text>
                    {historyList.length > 0 && (
                        <View style={[styles.tabBadge, activeTab === "history" && styles.tabBadgeActive]}>
                            <Text style={[styles.tabBadgeText, activeTab === "history" && styles.tabBadgeTextActive]}>
                                {historyList.length}
                            </Text>
                        </View>
                    )}
                </Pressable>
            </View>

            {currentList.length === 0 ? (
                <View style={styles.empty}>
                    <Ionicons
                        name={isHistory ? "time-outline" : "alarm-outline"}
                        size={48}
                        color={fg("#D1D5DB")}
                    />
                    <Text style={styles.emptyTitle}>
                        {isHistory ? t("reminders.emptyHistoryTitle") : t("reminders.emptyTitle")}
                    </Text>
                    <Text style={styles.emptyDesc}>
                        {isHistory ? t("reminders.emptyHistoryDesc") : t("reminders.emptyDesc")}
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={listWithAds}
                    keyExtractor={(item) => item.key}
                    onViewableItemsChanged={onViewableItemsChanged}
                    viewabilityConfig={viewabilityConfig}
                    renderItem={renderItem}
                    contentContainerStyle={{
                        paddingHorizontal: 16,
                        paddingBottom: Math.max(24, insets.bottom + 80),
                        gap: 10,
                    }}
                    showsVerticalScrollIndicator={false}
                />
            )}

            {/* Banner reklam — ekran altı (sadece premium olmayanlarda) */}
            {!isPremium && (
                <View style={[styles.bannerWrap, { paddingBottom: Math.max(8, insets.bottom) }]}>
                    <BannerAd
                        unitId={BANNER_AD_UNIT_ID}
                        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
                        requestOptions={{ requestNonPersonalizedAdsOnly: false }}
                    />
                </View>
            )}

            <CancelConfirmModal
                visible={!!cancelTarget}
                title={cancelTarget?.item.title ?? ""}
                mode={cancelTarget?.mode ?? "cancel"}
                onConfirm={confirmCancel}
                onClose={() => setCancelTarget(null)}
            />
        </View>
    );
}

// ── Cancel Confirm Modal ─────────────────────────────────────────────────────

function CancelConfirmModal({
    visible,
    title,
    mode,
    onConfirm,
    onClose,
}: {
    visible: boolean;
    title: string;
    mode: "cancel" | "delete";
    onConfirm: () => void;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            scaleAnim.setValue(0.85);
            opacityAnim.setValue(0);
            Animated.parallel([
                Animated.spring(scaleAnim, { toValue: 1, damping: 18, stiffness: 200, useNativeDriver: true }),
                Animated.timing(opacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
            ]).start();
        }
    }, [visible, opacityAnim, scaleAnim]);

    if (!visible) return null;

    return (
        <Modal transparent animationType="none" visible statusBarTranslucent onRequestClose={onClose}>
            <Pressable style={cm.overlay} onPress={onClose}>
                <Animated.View style={[cm.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable style={{ width: "100%" }} onPress={() => { }}>
                        <View style={cm.iconWrap}>
                            <Ionicons name={mode === "delete" ? "trash-outline" : "alarm-outline"} size={26} color={fg("#E53935")} />
                        </View>
                        <Text style={cm.title}>
                            {mode === "delete" ? t("common.confirmDelete") : t("reminders.cancelTitle")}
                        </Text>
                        {mode === "cancel" && <Text style={cm.body}>{t("reminders.cancelBody")}</Text>}
                        {!!title && (
                            <Text style={cm.reminderName} numberOfLines={2}>"{title}"</Text>
                        )}
                        <View style={cm.btnRow}>
                            <Pressable
                                style={({ pressed }) => [cm.btn, cm.btnCancel, pressed && cm.btnPressed]}
                                onPress={onClose}
                            >
                                <Text style={cm.btnCancelText}>{t("common.cancel")}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [cm.btn, cm.btnConfirm, pressed && cm.btnPressed]}
                                onPress={onConfirm}
                            >
                                <Text style={cm.btnConfirmText}>
                                    {mode === "delete" ? t("common.deleteBtn") : t("reminders.cancelConfirm")}
                                </Text>
                            </Pressable>
                        </View>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const cm = themed({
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
        width: 58, height: 58, borderRadius: 18,
        backgroundColor: "#FFF0F0", alignItems: "center",
        justifyContent: "center", marginBottom: 16, alignSelf: "center",
    },
    title: { fontSize: 16, fontWeight: "800", color: "#111", textAlign: "center", marginBottom: 8 },
    body: { fontSize: 13, color: "#6B7280", fontWeight: "500", textAlign: "center", lineHeight: 19 },
    reminderName: {
        fontSize: 13, color: "#374151", fontWeight: "700",
        textAlign: "center", marginTop: 8,
    },
    btnRow: { flexDirection: "row", gap: 10, width: "100%", marginTop: 22 },
    btn: { flex: 1, height: 46, borderRadius: 13, alignItems: "center", justifyContent: "center" },
    btnPressed: { opacity: 0.75 },
    btnCancel: { backgroundColor: "#F7F8FA", borderWidth: 0.5, borderColor: "#E5E7EB" },
    btnConfirm: { backgroundColor: "#E53935" },
    btnCancelText: { fontSize: 14, fontWeight: "700", color: "#374151" },
    btnConfirmText: { fontSize: 14, fontWeight: "700", color: "#fff" },
});

const styles = themed({
    container: { flex: 1, backgroundColor: "#fff" },

    topBar: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    topTitle: { fontSize: 16, fontWeight: "800", color: "#111" },
    iconBtn: {
        width: 38, height: 38, borderRadius: 14,
        backgroundColor: "#F7F8FA", alignItems: "center",
        justifyContent: "center", borderWidth: 1, borderColor: "#EEF0F3",
    },
    iconBtnPlaceholder: { width: 38, height: 38 },

    tabRow: {
        flexDirection: "row",
        marginHorizontal: 16,
        marginBottom: 14,
        backgroundColor: "#F7F8FA",
        borderRadius: 14,
        padding: 4,
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    tab: {
        flex: 1, height: 38, borderRadius: 10,
        flexDirection: "row", alignItems: "center",
        justifyContent: "center", gap: 6,
    },
    tabActive: {
        backgroundColor: "#fff",
        shadowColor: "#000", shadowOpacity: 0.06,
        shadowRadius: 4, elevation: 2,
    },
    tabText: { fontSize: 13, fontWeight: "700", color: "#9AA0A6" },
    tabTextActive: { color: "#111" },
    tabBadge: {
        minWidth: 18, height: 18, borderRadius: 9,
        backgroundColor: "#E5E7EB", alignItems: "center",
        justifyContent: "center", paddingHorizontal: 4,
    },
    tabBadgeActive: { backgroundColor: "#7C3AED" },
    tabBadgeText: { fontSize: 10, fontWeight: "800", color: "#6B7280" },
    tabBadgeTextActive: { color: "#fff" },

    card: {
        flexDirection: "row", alignItems: "center",
        backgroundColor: "#F7F8FA", borderRadius: 16,
        borderWidth: 1, borderColor: "#EEF0F3",
        padding: 10, gap: 12,
    },
    cardHistory: { opacity: 0.7 },
    thumbnail: { width: 58, height: 58, borderRadius: 10, backgroundColor: "#E5E7EB" },
    cardBody: { flex: 1, gap: 6 },
    cardTitle: { fontSize: 14, fontWeight: "700", color: "#111" },
    dateRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    dateText: { fontSize: 12, color: "#6B7280", fontWeight: "500" },
    dateDot: { fontSize: 12, color: "#D1D5DB" },
    cancelBtn: {
        width: 32, height: 32, borderRadius: 10,
        backgroundColor: "#FFF1F1", alignItems: "center",
        justifyContent: "center", borderWidth: 1, borderColor: "#FEE4E2",
    },

    empty: {
        flex: 1, alignItems: "center", justifyContent: "center",
        gap: 10, paddingHorizontal: 40,
    },
    emptyTitle: { fontSize: 16, fontWeight: "800", color: "#374151" },
    emptyDesc: { fontSize: 13, color: "#9AA0A6", textAlign: "center", lineHeight: 20 },

    bannerWrap: {
        position: "absolute",
        bottom: 0, left: 0, right: 0,
        alignItems: "center",
        backgroundColor: "#fff",
        borderTopWidth: 1,
        borderTopColor: "#EEF0F3",
    },
});