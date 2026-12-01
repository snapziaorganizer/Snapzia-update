import React, { useMemo, useState, useCallback } from "react";
import {
    View, Text, StyleSheet, FlatList, Pressable, Alert,
    Modal, TextInput, TouchableOpacity,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as LocalAuthentication from "expo-local-authentication";

import ScreenshotCard from "../../src/components/list/ScreenshotCard";
import { useFolders } from "../../src/store/folders";
import { useScreenshots } from "../../src/store/screenshots";
import { useFavorites } from "../../src/store/favorites";
import { useTranslation } from "../../src/i18n/useTranslation";
import type { CategoryKey, ScreenshotItem } from "../../src/data/mockScreenshots";
import AssetImage from "../../src/components/ui/AssetImage";
import { fg, themed } from "../../src/theme/theme";

function isCategoryKey(value: string): value is CategoryKey {
    return (
        value === "shopping" ||
        value === "messages" ||
        value === "ideas" ||
        value === "documents" ||
        value === "media" ||
        value === "other" ||
        value === "new"
    );
}

export default function FolderDetailScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

    // ── Gizli klasör kilidi ────────────────────────────────────────────────────
    const [unlocked, setUnlocked] = useState(false);
    const [lockPinInput, setLockPinInput] = useState("");
    const [lockPinError, setLockPinError] = useState(false);
    const lockPinRef = React.useRef(""); // stale closure koruması

    // ── Klasöre ekle modal ────────────────────────────────────────────────────
    const [addModalVisible, setAddModalVisible] = useState(false);
    const [addPinModalVisible, setAddPinModalVisible] = useState(false);
    const [addPinInput, setAddPinInput] = useState("");
    const [addPinError, setAddPinError] = useState(false);
    const [pendingAddId, setPendingAddId] = useState<string | null>(null);
    const addPinRef = React.useRef(""); // stale closure'dan korunmak için
    const [addPinVerified, setAddPinVerified] = useState(false); // bu ekleme oturumunda PIN bir kez doğrulandı mı

    // ── Route & Store ─────────────────────────────────────────────────────────
    const params = useLocalSearchParams<{ name?: string }>();
    const routeNameRaw = typeof params.name === "string" ? params.name : "all";
    const raw = decodeURIComponent(routeNameRaw).trim();
    const rawLower = raw.toLowerCase();
    const isAll = rawLower === "all";

    const {
        findCustomFolderByTitle,
        removeFolder,
        addScreenshotToFolder,
        removeScreenshotFromFolder,
        secretHiddenIds,
    } = useFolders();
    const { screenshots } = useScreenshots();
    const { favorites, addFavorite, removeFavorite } = useFavorites();

    const favoriteIdSet = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

    const customFolder = useMemo(() => {
        if (isAll) return undefined;
        if (isCategoryKey(rawLower)) return undefined;
        return findCustomFolderByTitle(raw);
    }, [findCustomFolderByTitle, isAll, raw, rawLower]);

    const isSecret = !!customFolder?.isSecret;

    const headerTitle = useMemo(() => {
        if (isAll) return t("categories.all");
        if (isCategoryKey(rawLower)) return t(`categories.${rawLower}`);
        if (customFolder) return customFolder.title;
        return raw;
    }, [customFolder, isAll, raw, rawLower, t]);

    const items = useMemo(() => {
        if (isAll) return screenshots.filter((s) => !secretHiddenIds.has(s.id));
        if (isCategoryKey(rawLower)) return screenshots.filter((s) => s.categoryKey === rawLower && !secretHiddenIds.has(s.id));
        if (customFolder) {
            // Gizli klasörün kendi içeriğini filtreleme
            if (customFolder.isSecret) {
                const map = new Map(screenshots.map((s) => [s.id, s] as const));
                return customFolder.screenshotIds
                    .map((id) => map.get(id))
                    .filter(Boolean) as ScreenshotItem[];
            }
            // Normal klasör — gizli ss'leri gösterme
            const map = new Map(screenshots.map((s) => [s.id, s] as const));
            return customFolder.screenshotIds
                .map((id) => map.get(id))
                .filter((s): s is ScreenshotItem => !!s && !secretHiddenIds.has(s.id));
        }
        return [];
    }, [customFolder, isAll, rawLower, screenshots, secretHiddenIds]);

    // ── Handlers ──────────────────────────────────────────────────────────────

    const toggleFavorite = (id: string) => {
        if (favoriteIdSet.has(id)) { removeFavorite(id); return; }
        const item = screenshots.find((s) => s.id === id);
        if (item) addFavorite(item);
    };

    const handleDelete = () => {
        if (!customFolder) return;
        Alert.alert(
            t("folders.deleteFolderTitle"),
            t("folders.deleteFolderConfirm", { title: customFolder.title }),
            [
                { text: t("common.cancel"), style: "cancel" },
                {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: () => { removeFolder(customFolder.id); router.back(); },
                },
            ],
        );
    };

    // Parmak izi / Face ID: yalnız cihazda kayıtlı biyometri varsa. PIN her zaman yedek.
    const [bioAvailable, setBioAvailable] = useState(false);
    const tryBiometric = useCallback(async () => {
        try {
            const res = await LocalAuthentication.authenticateAsync({
                promptMessage: t("folders.biometricPrompt"),
                cancelLabel: t("common.cancel"),
                disableDeviceFallback: true,
            });
            if (res.success) setUnlocked(true);
        } catch {
            // PIN ile devam
        }
    }, [t]);

    const needsLock = isSecret && !unlocked;
    React.useEffect(() => {
        if (!needsLock || !customFolder?.biometric) return;
        let alive = true;
        (async () => {
            try {
                const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
                if (!alive || !ok) return;
                setBioAvailable(true);
                tryBiometric();
            } catch {}
        })();
        return () => { alive = false; };
    }, [needsLock, customFolder?.biometric]);

    // Kilit açma PIN doğrulama
    const handleLockPinSubmit = () => {
        const pin = lockPinRef.current;
        if (customFolder?.pin && pin === customFolder.pin) {
            setLockPinError(false);
            setUnlocked(true);
        } else {
            setLockPinError(true);
            setLockPinInput("");
            lockPinRef.current = "";
        }
    };

    // Klasöre ekleme/çıkarma (seçim modalından)
    const handleAddScreenshot = useCallback((ssId: string) => {
        if (!customFolder) return;

        // Zaten içindeyse → çıkar (toggle, PIN gerekmez — zaten klasörün içindesin)
        if (customFolder.screenshotIds.includes(ssId)) {
            removeScreenshotFromFolder(customFolder.id, ssId);
            return;
        }

        // Gizli klasöre ekleme → bu oturumda PIN henüz doğrulanmadıysa sor
        if (isSecret && customFolder.pin && !addPinVerified) {
            setPendingAddId(ssId);
            setAddPinInput("");
            addPinRef.current = "";
            setAddPinError(false);
            setAddModalVisible(false);
            setTimeout(() => setAddPinModalVisible(true), 300);
            return;
        }

        // Normal klasör ya da bu oturumda PIN zaten doğrulanmış — direkt ekle
        addScreenshotToFolder(customFolder.id, ssId);
    }, [customFolder, isSecret, addPinVerified, addScreenshotToFolder, removeScreenshotFromFolder]);

    // "Ekle" PIN doğrulama
    const handleAddPinSubmit = useCallback(() => {
        if (!customFolder || !pendingAddId) return;
        const pin = addPinRef.current;
        if (pin === customFolder.pin) {
            addScreenshotToFolder(customFolder.id, pendingAddId);
            setAddPinVerified(true);
            setAddPinModalVisible(false);
            setAddPinInput("");
            addPinRef.current = "";
            setPendingAddId(null);
            setAddPinError(false);
            setTimeout(() => setAddModalVisible(true), 300);
        } else {
            setAddPinError(true);
            setAddPinInput("");
            addPinRef.current = "";
        }
    }, [customFolder, pendingAddId, addScreenshotToFolder]);

    // ── Gizli klasör kilitli görünümü ─────────────────────────────────────────
    if (isSecret && !unlocked) {
        return (
            <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
                <View style={styles.headerRow}>
                    <Pressable onPress={() => router.back()}>
                        <Ionicons name="arrow-back" size={24} color={fg("#000")} />
                    </Pressable>
                    <View style={styles.headerTitleRow}>
                        <Ionicons name="lock-closed" size={16} color={fg("#7C3AED")} style={{ marginRight: 6 }} />
                        <Text style={styles.headerTitle}>{headerTitle}</Text>
                    </View>
                    <View style={{ width: 24 }} />
                </View>

                <View style={styles.lockCenterWrap}>
                    <View style={styles.lockIconWrap}>
                        <Ionicons name="lock-closed" size={36} color={fg("#7C3AED")} />
                    </View>
                    <Text style={styles.lockTitle}>{customFolder?.title ?? t("folders.secretFolder")}</Text>
                    <Text style={styles.lockSubtitle}>{t("folders.enterPin")}</Text>

                    <TextInput
                        style={[styles.pinInput, lockPinError && styles.pinInputError]}
                        value={lockPinInput}
                        onChangeText={(v) => {
                            const clean = v.replace(/[^0-9]/g, "").slice(0, 4);
                            setLockPinInput(clean);
                            lockPinRef.current = clean;
                            setLockPinError(false);
                            if (clean.length === 4) setTimeout(() => handleLockPinSubmit(), 100);
                        }}
                        keyboardType="number-pad"
                        maxLength={4}
                        secureTextEntry
                        placeholder="••••"
                        placeholderTextColor="#BABFC6"
                        autoFocus
                    />

                    {lockPinError && (
                        <Text style={styles.pinErrorText}>
                            {t("folders.wrongPin")}
                        </Text>)}

                    {bioAvailable && (
                        <Pressable style={styles.cancelBtn} onPress={tryBiometric}>
                            <Text style={styles.cancelBtnText}>{t("folders.useBiometric")}</Text>
                        </Pressable>
                    )}

                    <View style={styles.pinButtons}>
                        <Pressable style={styles.cancelBtn} onPress={() => router.back()}>
                            <Text style={styles.cancelBtnText}>{t("common.cancel")}</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.confirmBtn, lockPinInput.length !== 4 && styles.confirmBtnDisabled]}
                            onPress={handleLockPinSubmit}
                            disabled={lockPinInput.length !== 4}
                        >
                            <Text style={styles.confirmBtnText}>{t("common.confirm")}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        );
    }

    // ── Ana görünüm ───────────────────────────────────────────────────────────
    return (
        <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>

            {/* Header */}
            <View style={styles.headerRow}>
                <Pressable onPress={() => router.back()}>
                    <Ionicons name="arrow-back" size={24} color={fg("#000")} />
                </Pressable>
                <View style={styles.headerTitleRow}>
                    {isSecret && (
                        <Ionicons name="lock-closed" size={16} color={fg("#7C3AED")} style={{ marginRight: 6 }} />
                    )}
                    <Text style={styles.headerTitle}>{headerTitle}</Text>
                </View>
                <View style={{ width: 24 }} />
            </View>

            {/* Klasör aksiyonları */}
            {customFolder && (
                <View style={styles.folderActionRow}>
                    <Pressable style={styles.addButton} onPress={() => { setAddPinVerified(false); setAddModalVisible(true); }}>
                        <Ionicons name="add-circle-outline" size={18} color="#fff" />
                        <Text style={styles.addButtonText}>{t("folders.addToFolder")}</Text>
                    </Pressable>
                    <Pressable style={styles.deleteButton} onPress={handleDelete}>
                        <Ionicons name="trash-outline" size={18} color="#fff" />
                        <Text style={styles.deleteText}>{t("folders.deleteFolderButton")}</Text>
                    </Pressable>
                </View>
            )}

            {/* İçerik */}
            {items.length === 0 ? (
                <Text style={styles.empty}>{t("folders.empty")}</Text>
            ) : (
                <FlatList
                    data={items}
                    numColumns={2}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                        <ScreenshotCard
                            id={item.id}
                            image={item.image}
                            text={item.text}
                            createdAt={item.createdAt}
                            categoryKey={item.categoryKey}
                            title={item.title}
                            favoriteActive={favoriteIdSet.has(item.id)}
                            onToggleFavorite={toggleFavorite}
                            onPress={() => router.push(`/screenshot/${item.id}${isSecret ? "?fromSecret=1" : ""}`)}
                        />
                    )}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: Math.max(80, insets.bottom + 80) }}
                />
            )}

            {/* ── SS Seçim Modalı ── */}
            <Modal
                visible={addModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setAddModalVisible(false)}
            >
                <View style={[styles.addModalContainer, { paddingTop: insets.top + 16 }]}>
                    <View style={styles.addModalHeader}>
                        <Text style={styles.addModalTitle}>
                            {isSecret ? t("folders.addToSecretFolder") : t("folders.addToFolder")}
                        </Text>
                        <Pressable onPress={() => setAddModalVisible(false)} hitSlop={10}>
                            <Ionicons name="close" size={24} color={fg("#111")} />
                        </Pressable>
                    </View>

                    {isSecret && (
                        <View style={styles.secretBanner}>
                            <Ionicons name="eye-off-outline" size={14} color={fg("#7C3AED")} />
                            <Text style={styles.secretBannerText}>
                                {t("folders.secretHideHint")}
                            </Text>
                        </View>
                    )}

                    {screenshots.length === 0 ? (
                        <View style={styles.addModalEmpty}>
                            <Ionicons name="images-outline" size={40} color={fg("#C8D0E0")} />
                            <Text style={styles.addModalEmptyText}>{t("home.emptyTitle")}</Text>
                        </View>
                    ) : (
                        <FlatList
                            data={screenshots}
                            numColumns={3}
                            keyExtractor={(ss) => ss.id}
                            contentContainerStyle={styles.addModalGrid}
                            renderItem={({ item: ss }) => {
                                const inFolder = customFolder?.screenshotIds.includes(ss.id) ?? false;
                                return (
                                    <TouchableOpacity
                                        style={[styles.addModalThumb, inFolder && styles.addModalThumbSelected]}
                                        onPress={() => handleAddScreenshot(ss.id)}
                                        activeOpacity={0.75}
                                    >
                                        <AssetImage
                                            source={{ uri: ss.localUri ?? ss.image }}
                                            style={styles.addModalThumbImg}
                                            resizeMode="cover"
                                        />
                                        {inFolder && (
                                            <View style={styles.addModalCheckOverlay}>
                                                <Ionicons name="checkmark-circle" size={26} color={fg("#7C3AED")} />
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            }}
                        />
                    )}

                    <View style={[styles.addModalFooter, { paddingBottom: insets.bottom + 16 }]}>
                        <Pressable style={styles.addModalDoneBtn} onPress={() => setAddModalVisible(false)}>
                            <Text style={styles.addModalDoneBtnText}>{t("common.done")}</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>

            {/* ── Gizli Klasör PIN Modalı (ekleme sırasında) ── */}
            <Modal
                visible={addPinModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    setAddPinModalVisible(false);
                    setPendingAddId(null);
                    setTimeout(() => setAddModalVisible(true), 300);
                }}
            >
                <View style={styles.overlay}>
                    <View style={styles.pinBox}>
                        <View style={styles.pinIconWrap}>
                            <Ionicons name="lock-closed" size={32} color={fg("#7C3AED")} />
                        </View>
                        <Text style={styles.pinTitle}>{customFolder?.title ?? t("folders.secretFolder")}</Text>
                        <Text style={styles.pinSubtitle}>{t("folders.addPinSubtitle")}</Text>

                        <TextInput
                            style={[styles.pinInput, addPinError && styles.pinInputError]}
                            value={addPinInput}
                            keyboardType="number-pad"
                            maxLength={4}
                            secureTextEntry
                            placeholder="••••"
                            placeholderTextColor="#BABFC6"
                            autoFocus
                            onChangeText={(v) => {
                                const clean = v.replace(/[^0-9]/g, "").slice(0, 4);
                                setAddPinInput(clean);
                                addPinRef.current = clean;
                                setAddPinError(false);
                                if (clean.length === 4) setTimeout(() => handleAddPinSubmit(), 100);
                            }}
                        />

                        {addPinError && (
                            <Text style={styles.pinErrorText}>
                                {t("folders.wrongPin")}
                            </Text>
                        )}

                        <View style={styles.pinButtons}>
                            <Pressable
                                style={styles.cancelBtn}
                                onPress={() => {
                                    setAddPinModalVisible(false);
                                    setAddPinInput("");
                                    addPinRef.current = "";
                                    setPendingAddId(null);
                                    setTimeout(() => setAddModalVisible(true), 300);
                                }}
                            >
                                <Text style={styles.cancelBtnText}>{t("common.cancel")}</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.confirmBtn, addPinInput.length !== 4 && styles.confirmBtnDisabled]}
                                onPress={handleAddPinSubmit}
                                disabled={addPinInput.length !== 4}
                            >
                                <Text style={styles.confirmBtnText}>{t("common.confirm")}</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = themed({
    container: { flex: 1, backgroundColor: "#fff", padding: 16 },

    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },
    headerTitleRow: { flexDirection: "row", alignItems: "center" },
    headerTitle: { color: "#111", fontSize: 18, fontWeight: "600" },

    // Kilit ekranı
    lockCenterWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
    },
    lockIconWrap: {
        width: 72,
        height: 72,
        borderRadius: 22,
        backgroundColor: "#F5F3FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
    },
    lockTitle: { fontSize: 18, fontWeight: "700", color: "#111", marginBottom: 6, textAlign: "center" },
    lockSubtitle: { fontSize: 13, color: "#88909A", marginBottom: 24, textAlign: "center" },

    // Klasör aksiyon butonları
    folderActionRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
    addButton: {
        flex: 1,
        height: 44,
        backgroundColor: "#7C3AED",
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 6,
    },
    addButtonText: { color: "#fff", fontWeight: "600" },
    deleteButton: {
        height: 44,
        paddingHorizontal: 16,
        backgroundColor: "#E74C3C",
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 6,
    },
    deleteText: { color: "#fff", fontWeight: "600" },

    empty: { textAlign: "center", color: "#888", marginTop: 20 },

    // Seçim modalı
    addModalContainer: { flex: 1, backgroundColor: "#fff" },
    addModalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: "#F0F0F5",
    },
    addModalTitle: { fontSize: 17, fontWeight: "800", color: "#111" },
    secretBanner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: "#F5F3FF",
        marginHorizontal: 16,
        marginTop: 10,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    secretBannerText: { fontSize: 12, fontWeight: "600", color: "#7C3AED" },
    addModalEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
    addModalEmptyText: { color: "#888", fontWeight: "600" },
    addModalGrid: { padding: 12 },
    addModalThumb: {
        flex: 1,
        margin: 3,
        aspectRatio: 1,
        borderRadius: 10,
        overflow: "hidden",
        borderWidth: 2.5,
        borderColor: "transparent",
    },
    addModalThumbSelected: { borderColor: "#7C3AED" },
    addModalThumbImg: { width: "100%", height: "100%" },
    addModalCheckOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(124,58,237,0.2)",
        alignItems: "center",
        justifyContent: "center",
    },
    addModalFooter: {
        paddingHorizontal: 16,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: "#F0F0F5",
    },
    addModalDoneBtn: {
        height: 50,
        backgroundColor: "#111",
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
    },
    addModalDoneBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },

    // PIN overlay (ekleme sırasında)
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.45)",
        alignItems: "center",
        justifyContent: "center",
    },
    pinBox: {
        width: 300,
        backgroundColor: "#fff",
        borderRadius: 20,
        padding: 28,
        alignItems: "center",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        elevation: 10,
    },
    pinIconWrap: {
        width: 64,
        height: 64,
        borderRadius: 20,
        backgroundColor: "#F5F3FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
    },
    pinTitle: { fontSize: 17, fontWeight: "700", color: "#111", marginBottom: 6, textAlign: "center" },
    pinSubtitle: { fontSize: 13, color: "#88909A", marginBottom: 20, textAlign: "center" },
    pinInput: {
        width: "100%",
        height: 52,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: "#E5E7EB",
        backgroundColor: "#F9FAFB",
        fontSize: 24,
        fontWeight: "700",
        textAlign: "center",
        letterSpacing: 8,
        color: "#111",
        marginBottom: 8,
    },
    pinInputError: { borderColor: "#E74C3C", backgroundColor: "#FFF5F5" },
    pinErrorText: { fontSize: 12, color: "#E74C3C", marginBottom: 8 },
    pinButtons: { flexDirection: "row", gap: 10, marginTop: 12, width: "100%" },
    cancelBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: "#E5E7EB",
        alignItems: "center",
        justifyContent: "center",
    },
    cancelBtnText: { fontSize: 15, fontWeight: "600", color: "#374151" },
    confirmBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: "#7C3AED",
        alignItems: "center",
        justifyContent: "center",
    },
    confirmBtnDisabled: { backgroundColor: "#D1D5DB" },
    confirmBtnText: { fontSize: 15, fontWeight: "600", color: "#fff" },
});