import {
    View,
    Text,
    StyleSheet,
    FlatList,
    Pressable,
    Modal,
    
    Animated,
    Dimensions,
    StatusBar,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRef, useState, useCallback, useEffect } from "react";

import ScreenshotCard from "../../src/components/list/ScreenshotCard";
import NativeAdCard from "../../src/components/list/NativeAdCard";
import { useVisibleAdKeys } from "../../src/hooks/useVisibleAdKeys";
import { injectAds } from "../../src/utils/injectAds";
import { usePending } from "../../src/store/pending";
import { useScreenshots } from "../../src/store/screenshots";
import { useTranslation } from "../../src/i18n/useTranslation";
import { useUndo } from "../../src/store/undo";
import UndoToast from "../../src/components/ui/UndoToast";
import type { ScreenshotItem } from "../../src/data/mockScreenshots";
import { useAdManager } from "../../src/hooks/useAdManager";
import AssetImage from "../../src/components/ui/AssetImage";
import { fg, themed } from "../../src/theme/theme";

const SCREEN_HEIGHT = Dimensions.get("window").height;

// ── Image Preview Modal ───────────────────────────────────────────────────────

function ImagePreviewModal({
    item,
    visible,
    onClose,
}: {
    item: ScreenshotItem | null;
    visible: boolean;
    onClose: () => void;
}) {
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            opacityAnim.setValue(0);
            Animated.timing(opacityAnim, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }).start();
        }
    }, [visible]);

    if (!visible || !item) return null;

    return (
        <Modal
            transparent
            animationType="none"
            visible={visible}
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <StatusBar hidden />
            <Animated.View style={[preview.root, { opacity: opacityAnim }]}>
                {/* Backdrop — tap to close */}
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

                {/* Image */}
                <AssetImage source={{ uri: item.image }} style={preview.image} resizeMode="contain" />

                {/* Close button */}
                <Pressable style={preview.closeBtn} onPress={onClose}>
                    <Ionicons name="close" size={22} color="#fff" />
                </Pressable>

                {/* Title */}
                <View style={preview.titleWrap}>
                    <Text style={preview.title} numberOfLines={2}>
                        {item.title}
                    </Text>
                </View>
            </Animated.View>
        </Modal>
    );
}

// ── Bottom Sheet ──────────────────────────────────────────────────────────────

function PendingBottomSheet({
    item,
    visible,
    onClose,
    onDelete,
}: {
    item: ScreenshotItem | null;
    visible: boolean;
    onClose: () => void;
    onDelete: () => void;
}) {
    const { t } = useTranslation();
    const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

    const handleClose = useCallback(() => {
        Animated.timing(slideAnim, {
            toValue: SCREEN_HEIGHT,
            duration: 220,
            useNativeDriver: true,
        }).start(() => onClose());
    }, [onClose, slideAnim]);

    useEffect(() => {
        if (visible) {
            slideAnim.setValue(SCREEN_HEIGHT);
            Animated.spring(slideAnim, {
                toValue: 0,
                damping: 20,
                stiffness: 180,
                useNativeDriver: true,
            }).start();
        }
    }, [visible]);

    if (!visible || !item) return null;

    const handleDelete = () => {
        handleClose();
        // Small delay so sheet closes before delete runs
        setTimeout(() => onDelete(), 250);
    };

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={handleClose}>
            {/* Backdrop */}
            <Pressable style={sheet.backdrop} onPress={handleClose} />

            {/* Sheet */}
            <Animated.View style={[sheet.container, { transform: [{ translateY: slideAnim }] }]}>
                {/* Handle */}
                <View style={sheet.handle} />

                {/* Preview row */}
                <View style={sheet.previewRow}>
                    <AssetImage source={{ uri: item.image }} style={sheet.previewThumb} resizeMode="cover" />
                    <Text style={sheet.previewTitle} numberOfLines={2}>
                        {item.title}
                    </Text>
                </View>

                <View style={sheet.divider} />

                {/* Delete action */}
                <Pressable
                    style={({ pressed }) => [sheet.action, pressed && sheet.actionPressed]}
                    onPress={handleDelete}
                >
                    <View style={[sheet.actionIcon, sheet.actionIconRed]}>
                        <Ionicons name="trash-outline" size={18} color={fg("#E53935")} />
                    </View>
                    <Text style={[sheet.actionLabel, sheet.actionLabelRed]}>{t("common.delete")}</Text>
                </Pressable>

                {/* Cancel */}
                <Pressable
                    style={({ pressed }) => [sheet.cancelBtn, pressed && sheet.actionPressed]}
                    onPress={handleClose}
                >
                    <Text style={sheet.cancelLabel}>{t("common.cancel")}</Text>
                </Pressable>
            </Animated.View>
        </Modal>
    );
}

// ── Confirm Modal ─────────────────────────────────────────────────────────────

function ConfirmModal({
    visible,
    count,
    onConfirm,
    onCancel,
}: {
    visible: boolean;
    count: number;
    onConfirm: () => void;
    onCancel: () => void;
}) {
    const { t } = useTranslation();
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            scaleAnim.setValue(0.85);
            opacityAnim.setValue(0);
            Animated.parallel([
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    damping: 18,
                    stiffness: 200,
                    useNativeDriver: true,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 1,
                    duration: 180,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [visible]);

    if (!visible) return null;

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={onCancel}>
            <Pressable style={confirm.overlay} onPress={onCancel}>
                <Animated.View style={[confirm.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <View style={confirm.iconWrap}>
                            <Ionicons name="checkmark-done-outline" size={28} color={fg("#2F80ED")} />
                        </View>
                        <Text style={confirm.title}>{t("pending.addAll")}</Text>
                        <Text style={confirm.body}>
                            {t("home.newScreenshotsSubtitle", { count })}
                            {"\n"}
                            {t("pending.completedMessage")}
                        </Text>
                        <View style={confirm.btnRow}>
                            <Pressable
                                style={({ pressed }) => [confirm.btn, confirm.btnCancel, pressed && confirm.btnPressed]}
                                onPress={onCancel}
                            >
                                <Text style={confirm.btnCancelText}>{t("common.cancel")}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [confirm.btn, confirm.btnConfirm, pressed && confirm.btnPressed]}
                                onPress={onConfirm}
                            >
                                <Text style={confirm.btnConfirmText}>{t("common.ok")}</Text>
                            </Pressable>
                        </View>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

// ── Undo Toast Wrapper ───────────────────────────────────────────────────────

function UndoToastWrapper() {
    const { visible, message, durationMs, undo, hideUndo } = useUndo();
    return (
        <UndoToast
            visible={visible}
            message={message}
            durationMs={durationMs}
            onAction={undo}
            onDismiss={hideUndo}
        />
    );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function PendingScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets(); // ✅ eklendi (alt padding için)

    const { pending, clearPending, removePending, addPending } = usePending();
    const { showInterstitialAd, showQuickAd } = useAdManager();
    const { visibleAdKeys, onViewableItemsChanged, viewabilityConfig } = useVisibleAdKeys();
    const { addScreenshot } = useScreenshots();
    const { showUndo } = useUndo();

    const [selectedItem, setSelectedItem] = useState<ScreenshotItem | null>(null);
    const [sheetVisible, setSheetVisible] = useState(false);
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [previewItem, setPreviewItem] = useState<ScreenshotItem | null>(null);
    const [previewVisible, setPreviewVisible] = useState(false);

    const openSheet = (item: ScreenshotItem) => {
        setSelectedItem(item);
        setSheetVisible(true);
    };

    const closeSheet = () => {
        setSheetVisible(false);
        setSelectedItem(null);
    };

    const handleDelete = () => {
        if (!selectedItem) return;
        const deleted = selectedItem;
        removePending(deleted.id);
        showUndo({
            message: t("common.deletedItem", { title: deleted.title }),
            durationMs: 4500,
            onUndo: () => addPending(deleted),
        });
        setTimeout(() => { showQuickAd(); }, 500);
    };

    const addAllToMain = () => {
        if (pending.length === 0) return;
        setConfirmVisible(true);
    };

    const handleConfirmAddAll = () => {
        setConfirmVisible(false);
        pending.forEach((item) => addScreenshot(item));
        clearPending();
        // Toplu ekleme tamamlandı — reklam göster (frekans kurallarına uyarsa)
        setTimeout(() => { showInterstitialAd(); }, 600);
        router.back();
    };

    return (
        <View style={{ flex: 1 }}>
            <SafeAreaView style={styles.safe}>
                <View style={styles.headerRow}>
                    <Pressable style={styles.backBtn} onPress={() => router.back()}>
                        <Ionicons name="chevron-back" size={20} color={fg("#111")} />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerTitle}>{t("pending.title")}</Text>
                        {pending.length > 0 && (
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{pending.length}</Text>
                            </View>
                        )}
                    </View>
                    <View style={{ width: 38 }} />
                </View>

                {pending.length === 0 ? (
                    <View style={styles.emptyWrap}>
                        <View style={styles.emptyIcon}>
                            <Ionicons name="images-outline" size={32} color={fg("#9AA0A6")} />
                        </View>
                        <Text style={styles.emptyTitle}>{t("pending.empty")}</Text>
                    </View>
                ) : (
                    <>
                        <Pressable style={styles.banner} onPress={addAllToMain}>
                            <View style={styles.bannerLeft}>
                                <View style={styles.bannerIcon}>
                                    <Ionicons name="checkmark-done-outline" size={19} color={fg("#2F80ED")} />
                                </View>
                                <View>
                                    <Text style={styles.bannerTitle}>{t("pending.addAll")}</Text>
                                    <Text style={styles.bannerSub}>
                                        {t("home.newScreenshotsSubtitle", { count: pending.length })}
                                    </Text>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={17} color={fg("#2F80ED")} />
                        </Pressable>

                        <FlatList
                            data={injectAds(pending, 2)}
                            keyExtractor={(item) => item.key}
                            onViewableItemsChanged={onViewableItemsChanged}
                            viewabilityConfig={viewabilityConfig}
                            renderItem={({ item }) => {
                                if (item.type === "ad") return <NativeAdCard slot={`pending_${item.key}`} visible={visibleAdKeys.has(item.key)} />;
                                return (
                                    <View style={styles.row}>
                                        {item.items.map((ss) => (
                                            <View key={ss.id} style={styles.cardWrap}>
                                                <ScreenshotCard
                                                    id={ss.id}
                                                    image={ss.image}
                                                    text={ss.text}
                                                    createdAt={ss.createdAt}
                                                    title={ss.title}
                                                    categoryKey={ss.categoryKey}
                                                    onPress={() => {
                                                        setPreviewItem(ss);
                                                        setPreviewVisible(true);
                                                    }}
                                                    onLongPress={() => openSheet(ss)}
                                                    showFavoriteButton={false}
                                                />
                                                <Pressable
                                                    style={styles.addBtn}
                                                    onPress={() => {
                                                        addScreenshot(ss);
                                                        removePending(ss.id);
                                                    }}
                                                >
                                                    <Ionicons name="add" size={14} color="#fff" />
                                                    <Text style={styles.addBtnText}>{t("pending.addToMain")}</Text>
                                                </Pressable>
                                            </View>
                                        ))}
                                    </View>
                                );
                            }}
                            contentContainerStyle={[
                                styles.list,
                                { paddingBottom: Math.max(100, insets.bottom + 90) },
                            ]}
                            showsVerticalScrollIndicator={false}
                        />
                    </>
                )}

                {/* Bottom Sheet */}
                <PendingBottomSheet item={selectedItem} visible={sheetVisible} onClose={closeSheet} onDelete={handleDelete} />

                {/* Confirm Modal */}
                <ConfirmModal
                    visible={confirmVisible}
                    count={pending.length}
                    onConfirm={handleConfirmAddAll}
                    onCancel={() => setConfirmVisible(false)}
                />
            </SafeAreaView>

            <UndoToastWrapper />

            <ImagePreviewModal
                item={previewItem}
                visible={previewVisible}
                onClose={() => {
                    setPreviewVisible(false);
                    setPreviewItem(null);
                }}
            />
        </View>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const sheet = themed({
    backdrop: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.35)",
    },
    container: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: "#fff",
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        paddingHorizontal: 16,
        paddingBottom: 34,
        paddingTop: 12,
    },
    handle: {
        width: 38,
        height: 4,
        borderRadius: 2,
        backgroundColor: "#E0E0E0",
        alignSelf: "center",
        marginBottom: 16,
    },
    previewRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 14,
        paddingHorizontal: 2,
    },
    previewThumb: {
        width: 46,
        height: 46,
        borderRadius: 10,
        backgroundColor: "#F0F2F5",
    },
    previewTitle: {
        flex: 1,
        fontSize: 14,
        fontWeight: "700",
        color: "#111",
    },
    divider: {
        height: 0.5,
        backgroundColor: "#E5E7EB",
        marginBottom: 8,
    },
    action: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 13,
        paddingHorizontal: 4,
        borderRadius: 12,
    },
    actionPressed: {
        backgroundColor: "#F7F8FA",
    },
    actionIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    actionIconRed: {
        backgroundColor: "#FFF0F0",
    },
    actionLabel: {
        fontSize: 15,
        fontWeight: "600",
        color: "#111",
    },
    actionLabelRed: {
        color: "#E53935",
    },
    cancelBtn: {
        marginTop: 6,
        height: 50,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
    },
    cancelLabel: {
        fontSize: 15,
        fontWeight: "700",
        color: "#111",
    },
});

const styles = themed({
    safe: { flex: 1, backgroundColor: "#fff" },
    root: { flex: 1 },

    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingTop: 4,
        paddingBottom: 14,
    },
    backBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: "#F7F8FA",
        borderWidth: 0.5,
        borderColor: "#E5E7EB",
        alignItems: "center",
        justifyContent: "center",
    },
    headerCenter: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: "700",
        color: "#111",
    },
    badge: {
        backgroundColor: "#2F80ED",
        borderRadius: 10,
        minWidth: 22,
        height: 22,
        paddingHorizontal: 6,
        alignItems: "center",
        justifyContent: "center",
    },
    badgeText: {
        color: "#fff",
        fontSize: 12,
        fontWeight: "700",
    },

    banner: {
        marginHorizontal: 16,
        marginBottom: 16,
        height: 62,
        borderRadius: 16,
        backgroundColor: "#EEF4FF",
        borderWidth: 0.5,
        borderColor: "#C7DCFF",
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    bannerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
    bannerIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: "#fff",
        borderWidth: 0.5,
        borderColor: "#C7DCFF",
        alignItems: "center",
        justifyContent: "center",
    },
    bannerTitle: {
        fontSize: 13,
        fontWeight: "700",
        color: "#0C447C",
    },
    bannerSub: {
        fontSize: 11,
        fontWeight: "600",
        color: "#378ADD",
        marginTop: 1,
    },

    list: {
        paddingHorizontal: 16,
        paddingBottom: 100,
    },
    row: {
        gap: 12,
        marginBottom: 16,
    },

    emptyWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingBottom: 80,
        gap: 12,
    },
    emptyIcon: {
        width: 68,
        height: 68,
        borderRadius: 22,
        backgroundColor: "#F7F8FA",
        borderWidth: 0.5,
        borderColor: "#E5E7EB",
        alignItems: "center",
        justifyContent: "center",
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: "700",
        color: "#6B7280",
    },
    cardWrap: {
        flex: 1,
    },
    addBtn: {
        marginHorizontal: 6,
        marginTop: 4,
        height: 36,
        borderRadius: 10,
        backgroundColor: "#111",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
    },
    addBtnText: {
        color: "#fff",
        fontSize: 12,
        fontWeight: "700",
    },
});

const confirm = themed({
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
        fontSize: 17,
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
        lineHeight: 20,
        marginBottom: 24,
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
    btnConfirm: {
        backgroundColor: "#2F80ED",
    },
    btnCancelText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#374151",
    },
    btnConfirmText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#fff",
    },
});

const preview = themed({
    root: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.95)",
        alignItems: "center",
        justifyContent: "center",
    },
    image: {
        width: Dimensions.get("window").width,
        height: Dimensions.get("window").height,
    },
    closeBtn: {
        position: "absolute",
        top: 52,
        right: 16,
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: "rgba(255,255,255,0.15)",
        alignItems: "center",
        justifyContent: "center",
    },
    titleWrap: {
        position: "absolute",
        bottom: 48,
        left: 16,
        right: 16,
        backgroundColor: "rgba(0,0,0,0.5)",
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    title: {
        color: "#fff",
        fontSize: 13,
        fontWeight: "600",
        textAlign: "center",
    },
});