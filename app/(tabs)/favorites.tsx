import {
    View,
    Text,
    FlatList,
    TouchableOpacity,
    Modal,
    Pressable,
    Alert,
    Share,
    TextInput,
    Keyboard,
    Animated,
    BackHandler,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState, useRef, useEffect } from "react";

import ScreenshotCard from "../../src/components/list/ScreenshotCard";
import NativeAdCard from "../../src/components/list/NativeAdCard";
import { useVisibleAdKeys } from "../../src/hooks/useVisibleAdKeys";
import { injectAds } from "../../src/utils/injectAds";
import ItemActionsSheet from "../../src/components/ui/ItemActionsSheet";
import ItemOrganizeSheet, { type CategoryKey as OrganizeCategoryKey } from "../../src/components/ui/ItemOrganizeSheet";

import { useFavorites } from "../../src/store/favorites";
import { useTranslation } from "../../src/i18n/useTranslation";
import { useDeleteScreenshot } from "../../src/hooks/useDeleteScreenshot";
import { useScreenshots } from "../../src/store/screenshots";
import { useFolders } from "../../src/store/folders";
import EdgeSwipeTabs from "../../src/components/ui/EdgeSwipeTabs";
import { useAdManager } from "../../src/hooks/useAdManager";
import { onFavoriteAdded } from "../../src/hooks/useInAppReview";
import { resolveFileUri } from "../../src/utils/assetUri";
import { Platform } from "react-native";
import { fg, themed } from "../../src/theme/theme";
import { animateList } from "../../src/utils/layoutAnim";
import { useUndo } from "../../src/store/undo";

type SizeOption = "small" | "medium" | "large";
type SortOption = "newest" | "oldest" | "title";

export default function FavoritesScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

    const deleteScreenshot = useDeleteScreenshot();
    const { screenshots, updateScreenshotCategory, saveMultipleLocally, removeMultiple, restoreMultiple } =
        useScreenshots();
    const { showUndo } = useUndo();
    const { favorites, removeFavorite, addFavorite, isFavorite } = useFavorites();
    const { customFolders, addScreenshotToFolder, removeScreenshotFromFolder, isScreenshotInFolder, secretHiddenIds } = useFolders();
    // Gizli klasördeki görüntüler favorilerde görünmez (favori işareti saklı kalır)
    const visibleFavorites = useMemo(() => favorites.filter((f) => !secretHiddenIds.has(f.id)), [favorites, secretHiddenIds]);
    const { showQuickAd } = useAdManager();
    const { visibleAdKeys, onViewableItemsChanged, viewabilityConfig } = useVisibleAdKeys();

    const [size, setSize] = useState<SizeOption>("small");
    const [sizeModalVisible, setSizeModalVisible] = useState(false);

    const [sort, setSort] = useState<SortOption>("newest");
    const [sortModalVisible, setSortModalVisible] = useState(false);

    const [q, setQ] = useState("");

    const [sheetVisible, setSheetVisible] = useState(false);
    const [activeId, setActiveId] = useState<string | null>(null);

    const [organizeVisible, setOrganizeVisible] = useState(false);
    const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);

    // Seçim modu
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

    const enterSelectionMode = (id: string) => {
        setSelectionMode(true);
        setSelectedIds(new Set([id]));
    };

    const exitSelectionMode = () => {
        setSelectionMode(false);
        setSelectedIds(new Set());
    };

    useEffect(() => {
        if (!selectionMode) return;
        const sub = BackHandler.addEventListener("hardwareBackPress", () => {
            exitSelectionMode();
            return true;
        });
        return () => sub.remove();
    }, [selectionMode]);

    const toggleSelect = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleBulkRemoveFavorite = () => {
        animateList();
        selectedIds.forEach((id) => removeFavorite(id));
        exitSelectionMode();
        setTimeout(() => { showQuickAd(); }, 500);
    };

    const handleBulkSave = async () => {
        await saveMultipleLocally([...selectedIds]);
        exitSelectionMode();
    };

    const handleBulkDelete = () => {
        const ids = [...selectedIds];
        // Geri alma icin silinmeden onceki durum
        const deletedFavorites = favorites.filter((f) => selectedIds.has(f.id));
        const deletedScreenshots = screenshots
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => selectedIds.has(item.id));
        if (deletedFavorites.length === 0) return;

        animateList();
        ids.forEach((id) => removeFavorite(id));
        removeMultiple(ids);
        exitSelectionMode();

        showUndo({
            message: t("common.deletedCount", { count: deletedFavorites.length }),
            durationMs: 4500,
            onUndo: () => {
                animateList();
                restoreMultiple(deletedScreenshots);
                [...deletedFavorites].reverse().forEach(addFavorite);
            },
        });
        // Geri al bildirimi bitince (4.5 sn); reklam onun ustune gelmesin
        setTimeout(() => { showQuickAd(); }, 5200);
    };

    const numColumns = useMemo(() => {
        if (size === "small") return 3;
        if (size === "medium") return 2;
        return 1;
    }, [size]);

    const activeItem = useMemo(() => {
        if (!activeId) return undefined;
        return favorites.find((f) => f.id === activeId);
    }, [activeId, favorites]);

    const filteredSorted = useMemo(() => {
        const query = q.trim().toLowerCase();

        let list = visibleFavorites;

        if (query.length) {
            list = list.filter((x) => (x.title ?? "").toLowerCase().includes(query));
        }

        const sorted = [...list];

        if (sort === "title") {
            sorted.sort((a, b) => (a.title ?? "").localeCompare(b.title ?? ""));
        } else if (sort === "oldest") {
            sorted.reverse();
        }

        return sorted;
    }, [visibleFavorites, q, sort]);

    const openActions = (id: string) => {
        setActiveId(id);
        setSheetVisible(true);
    };

    const closeActions = () => {
        setSheetVisible(false);
        setActiveId(null);
    };

    const handleRemoveFromFavorites = () => {
        if (!activeItem) return;
        animateList();
        removeFavorite(activeItem.id);
        closeActions();
    };

    const handleAddNote = () => {
        if (!activeItem) return;
        router.push(`/screenshot/${activeItem.id}?openNote=1`);
        closeActions();
    };

    const handleShare = async () => {
        if (!activeItem?.image) return;

        try {
            await Share.share({
                message: Platform.OS === "ios" ? activeItem.title : `${activeItem.title}\n${activeItem.image}`,
                url: Platform.OS === "ios" ? await resolveFileUri(activeItem.localUri ?? activeItem.image) : activeItem.image,
            });
        } catch {
            Alert.alert(t("screenshotDetail.shareErrorTitle"), t("screenshotDetail.shareErrorMessage"));
        } finally {
            closeActions();
        }
    };

    const handleDelete = () => {
        if (!activeItem) return;
        setSheetVisible(false);
        setDeleteConfirmVisible(true);
    };

    const handleConfirmDelete = () => {
        if (!activeItem) return;
        deleteScreenshot(activeItem.id);
        setDeleteConfirmVisible(false);
        setActiveId(null);
        setTimeout(() => { showQuickAd(); }, 500);
    };

    const handleOpenOrganize = () => {
        if (!activeItem) return;
        setSheetVisible(false);
        setOrganizeVisible(true);
    };

    const handleSelectCategory = (key: OrganizeCategoryKey) => {
        if (!activeItem) return;

        updateScreenshotCategory(activeItem.id, key as any);

        if (isFavorite(activeItem.id)) {
            removeFavorite(activeItem.id);
            addFavorite({ ...activeItem, categoryKey: key as any });
            onFavoriteAdded();
        }
    };

    const toggleInFolder = (folderId: string) => {
        if (!activeItem) return;
        const exists = isScreenshotInFolder(folderId, activeItem.id);
        if (exists) removeScreenshotFromFolder(folderId, activeItem.id);
        else addScreenshotToFolder(folderId, activeItem.id);
    };

    return (
        <EdgeSwipeTabs>
            <SafeAreaView style={styles.safe}>
                <View style={styles.container}>
                    {/* Header */}
                    <View style={styles.headerRow}>
                        <View style={styles.headerLeft}>
                            <View style={styles.headerBadgeRow}>
                                <View style={styles.headerIconWrap}>
                                    <Ionicons name="heart" size={14} color={fg("#E74C3C")} />
                                </View>
                                <Text style={styles.headerBadgeText}>SnapZia</Text>
                            </View>
                            <View style={styles.headerTitleRow}>
                                <Text style={styles.headerRed}>Fav</Text>
                                <Text style={styles.headerBlack}>orites</Text>
                            </View>
                            {visibleFavorites.length > 0 && <Text style={styles.countLabel}>{visibleFavorites.length} items</Text>}
                        </View>

                        <View style={styles.headerActions}>
                            {selectionMode ? (
                                <TouchableOpacity style={styles.iconBtn} onPress={exitSelectionMode}>
                                    <Ionicons name="close" size={18} color={fg("#111")} />
                                </TouchableOpacity>
                            ) : (
                                <>
                                    <TouchableOpacity style={styles.iconBtn} onPress={() => setSortModalVisible(true)}>
                                        <Ionicons name="swap-vertical" size={18} color={fg("#111")} />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.iconBtn} onPress={() => setSizeModalVisible(true)}>
                                        <Ionicons name="grid-outline" size={18} color={fg("#111")} />
                                    </TouchableOpacity>
                                </>
                            )}
                        </View>
                    </View>

                    {/* Search */}
                    <View style={styles.searchWrap}>
                        <Ionicons name="search" size={18} color={fg("#6B7280")} />
                        <TextInput
                            style={styles.searchInput}
                            value={q}
                            onChangeText={setQ}
                            placeholder={t("common.search")}
                            placeholderTextColor="#9AA0A6"
                            autoCorrect={false}
                            autoCapitalize="none"
                            returnKeyType="search"
                            onSubmitEditing={() => Keyboard.dismiss()}
                        />
                        {!!q.length && (
                            <Pressable onPress={() => setQ("")} hitSlop={10}>
                                <Ionicons name="close-circle" size={18} color={fg("#9AA0A6")} />
                            </Pressable>
                        )}
                    </View>

                    {visibleFavorites.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <Ionicons name="heart-outline" size={30} color={fg("#9AA0A6")} />
                            <Text style={styles.emptyTitle}>{t("favorites.emptyTitle")}</Text>
                            <Text style={styles.emptyDesc}>{t("favorites.empty")}</Text>
                            <Pressable style={styles.emptyBtn} onPress={() => router.push("/")}>
                                <Text style={styles.emptyBtnText}>{t("favorites.emptyAction")}</Text>
                            </Pressable>
                        </View>
                    ) : filteredSorted.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <Ionicons name="search-outline" size={30} color={fg("#9AA0A6")} />
                            <Text style={styles.emptyTitle}>{t("favorites.noResultsTitle")}</Text>
                            <Text style={styles.emptyDesc}>{t("favorites.noResultsDesc")}</Text>
                        </View>
                    ) : (
                        <FlatList
                            key={`${size}-${numColumns}-${sort}`}
                            data={injectAds(filteredSorted, numColumns)}
                            keyExtractor={(item) => item.key}
                            onViewableItemsChanged={onViewableItemsChanged}
                            viewabilityConfig={viewabilityConfig}
                            renderItem={({ item }) => {
                                if (item.type === "ad") return <NativeAdCard slot={`fav_${item.key}`} visible={visibleAdKeys.has(item.key)} />;
                                return (
                                    <View style={{ flexDirection: "row" }}>
                                        {item.items.map((ss) => (
                                            <ScreenshotCard
                                                key={ss.id}
                                                id={ss.id}
                                                image={ss.image}
                                                text={ss.text}
                                                createdAt={ss.createdAt}
                                                localUri={ss.localUri}
                                                categoryKey={ss.categoryKey}
                                                title={ss.title}
                                                size={size as any}
                                                showFavoriteButton={!selectionMode}
                                                selectionMode={selectionMode}
                                                selected={selectedIds.has(ss.id)}
                                                onPress={() => {
                                                    if (selectionMode) toggleSelect(ss.id);
                                                    else router.push(`/screenshot/${ss.id}`);
                                                }}
                                                onLongPress={() => {
                                                    if (selectionMode) return;
                                                    enterSelectionMode(ss.id);
                                                }}
                                            />
                                        ))}
                                    </View>
                                );
                            }}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={{
                                paddingTop: 4,
                                paddingBottom: Math.max(90, insets.bottom + 24),
                            }}
                            keyboardShouldPersistTaps="handled"
                        />
                    )}

                    {selectionMode && (
                        <View style={[styles.bulkBar, { bottom: Math.max(16, insets.bottom + 16) }]}>
                            <View style={styles.bulkBarInner}>
                                <Text style={styles.bulkBarCount}>{t("common.selectedCount", { count: selectedIds.size })}</Text>
                                <View style={styles.bulkBtnRow}>
                                    <Pressable style={styles.bulkBtn} onPress={handleBulkRemoveFavorite}>
                                        <View style={styles.bulkBtnIcon}>
                                            <Ionicons name="heart-dislike-outline" size={19} color={fg("#2F80ED")} />
                                        </View>
                                        <Text style={styles.bulkBtnText}>{t("actions.removeFromFavorites")}</Text>
                                    </Pressable>
                                    <Pressable style={styles.bulkBtn} onPress={handleBulkSave}>
                                        <View style={styles.bulkBtnIcon}>
                                            <Ionicons name="save-outline" size={19} color={fg("#2F80ED")} />
                                        </View>
                                        <Text style={styles.bulkBtnText}>{t("actions.saveLocally")}</Text>
                                    </Pressable>
                                    <Pressable style={styles.bulkBtn} onPress={handleBulkDelete}>
                                        <View style={[styles.bulkBtnIcon, styles.bulkBtnIconDanger]}>
                                            <Ionicons name="trash-outline" size={19} color={fg("#E53935")} />
                                        </View>
                                        <Text style={[styles.bulkBtnText, styles.bulkBtnTextDanger]}>{t("common.delete")}</Text>
                                    </Pressable>
                                </View>
                            </View>
                        </View>
                    )}

                    {/* Size modal */}
                    <Modal
                        visible={sizeModalVisible}
                        transparent
                        animationType="fade"
                        presentationStyle="overFullScreen"
                        statusBarTranslucent
                        onRequestClose={() => setSizeModalVisible(false)}
                    >
                        <View style={styles.modalOverlay}>
                            <View style={styles.modalCard}>
                                <Text style={styles.modalTitle}>{t("favorites.gridSize")}</Text>

                                {[
                                    { key: "small", label: t("favorites.sizeSmall") },
                                    { key: "medium", label: t("favorites.sizeMedium") },
                                    { key: "large", label: t("favorites.sizeLarge") },
                                ].map((opt) => (
                                    <Pressable
                                        key={opt.key}
                                        style={[styles.optionRow, size === opt.key && styles.optionActive]}
                                        onPress={() => {
                                            setSize(opt.key as SizeOption);
                                            setSizeModalVisible(false);
                                        }}
                                    >
                                        <Text style={styles.optionText}>{opt.label}</Text>
                                        {size === opt.key && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    </Modal>

                    {/* Sort modal */}
                    <Modal
                        visible={sortModalVisible}
                        transparent
                        animationType="fade"
                        presentationStyle="overFullScreen"
                        statusBarTranslucent
                        onRequestClose={() => setSortModalVisible(false)}
                    >
                        <View style={styles.modalOverlay}>
                            <View style={styles.modalCard}>
                                <Text style={styles.modalTitle}>{t("favorites.sortTitleLabel")}</Text>

                                {[
                                    { key: "newest", label: t("favorites.sortNewest") },
                                    { key: "oldest", label: t("favorites.sortOldest") },
                                    { key: "title", label: t("favorites.sortTitle") },
                                ].map((opt) => (
                                    <Pressable
                                        key={opt.key}
                                        style={[styles.optionRow, sort === opt.key && styles.optionActive]}
                                        onPress={() => {
                                            setSort(opt.key as SortOption);
                                            setSortModalVisible(false);
                                        }}
                                    >
                                        <Text style={styles.optionText}>{opt.label}</Text>
                                        {sort === opt.key && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    </Modal>

                    <ItemActionsSheet
                        visible={sheetVisible}
                        title={activeItem?.title}
                        favoriteActive={true}
                        onClose={closeActions}
                        onToggleFavorite={handleRemoveFromFavorites}
                        onChangeCategory={handleOpenOrganize}
                        onAddNote={handleAddNote}
                        onShare={handleShare}
                        onDelete={handleDelete}
                    />

                    <ItemOrganizeSheet
                        visible={organizeVisible}
                        onClose={() => {
                            setOrganizeVisible(false);
                            setActiveId(null);
                        }}
                        categoryValue={(activeItem?.categoryKey as any) ?? "other"}
                        onSelectCategory={handleSelectCategory}
                        folders={customFolders.map((f) => ({ id: f.id, title: f.title }))}
                        isInFolder={(folderId) => (activeItem ? isScreenshotInFolder(folderId, activeItem.id) : false)}
                        onToggleFolder={toggleInFolder}
                    />

                    <DeleteConfirmModal
                        visible={deleteConfirmVisible}
                        title={activeItem?.title ?? ""}
                        onConfirm={handleConfirmDelete}
                        onCancel={() => setDeleteConfirmVisible(false)}
                    />
                </View>
            </SafeAreaView>
        </EdgeSwipeTabs>
    );
}

const styles = themed({
    safe: { flex: 1, backgroundColor: "#fff" },
    container: { flex: 1, paddingHorizontal: 16, paddingTop: 6 },

    headerRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        marginBottom: 12,
        marginTop: 6,
    },
    headerLeft: { gap: 4 },
    headerBadgeRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        marginBottom: 2,
    },
    headerIconWrap: {
        width: 20,
        height: 20,
        borderRadius: 6,
        backgroundColor: "#FFF0F0",
        alignItems: "center",
        justifyContent: "center",
    },
    headerBadgeText: {
        fontSize: 11,
        fontWeight: "700",
        color: "#9AA0A6",
        letterSpacing: 0.5,
        textTransform: "uppercase",
    },
    headerTitleRow: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 0,
    },
    headerRed: {
        fontSize: 26,
        fontWeight: "900",
        color: "#E74C3C",
        letterSpacing: -0.5,
    },
    headerBlack: {
        fontSize: 26,
        fontWeight: "900",
        color: "#111",
        letterSpacing: -0.5,
    },
    countLabel: {
        fontSize: 12,
        fontWeight: "600",
        color: "#9AA0A6",
        marginTop: 1,
    },

    headerActions: { flexDirection: "row", gap: 10, marginTop: 4 },
    iconBtn: {
        width: 40,
        height: 40,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },

    searchWrap: {
        height: 44,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    searchInput: { flex: 1, color: "#111", fontSize: 14 },

    emptyWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingBottom: 40,
        paddingHorizontal: 18,
        gap: 8,
    },
    emptyTitle: { fontSize: 16, fontWeight: "900", color: "#111", marginTop: 6 },
    emptyBtn: { backgroundColor: "#2F80ED", borderRadius: 14, paddingHorizontal: 20, paddingVertical: 12, marginTop: 14 },
    emptyBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
    emptyDesc: { textAlign: "center", color: "#6B7280", fontWeight: "700" },

    modalOverlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.35)",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
    },
    modalCard: { width: "100%", backgroundColor: "#fff", borderRadius: 16, padding: 16 },
    modalTitle: { color: "#111", fontSize: 16, fontWeight: "900", marginBottom: 10 },

    optionRow: {
        height: 48,
        borderRadius: 12,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    optionActive: { backgroundColor: "#EEF4FF" },
    optionText: { color: "#111", fontSize: 14, fontWeight: "800" },

    bulkBar: {
        position: "absolute",
        left: 16,
        right: 16,
        alignItems: "center",
    },
    bulkBarInner: {
        width: "100%",
        backgroundColor: "#fff",
        borderRadius: 20,
        paddingVertical: 12,
        paddingHorizontal: 16,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.14,
        shadowRadius: 24,
        elevation: 16,
        borderWidth: 1,
        borderColor: "#F0F0F0",
    },
    bulkBarCount: {
        fontSize: 12,
        fontWeight: "700",
        color: "#9AA0A6",
        textAlign: "center",
        marginBottom: 10,
    },
    bulkBtnRow: {
        flexDirection: "row",
        justifyContent: "space-around",
    },
    bulkBtn: {
        alignItems: "center",
        gap: 6,
        flex: 1,
    },
    bulkBtnIcon: {
        width: 48,
        height: 48,
        borderRadius: 16,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    bulkBtnIconDanger: {
        backgroundColor: "#FFF0F0",
    },
    bulkBtnText: {
        fontSize: 11,
        fontWeight: "700",
        color: "#2F80ED",
    },
    bulkBtnTextDanger: {
        color: "#E53935",
    },
});

// ── Delete Confirm Modal ──────────────────────────────────────────────────────

function DeleteConfirmModal({
    visible,
    title,
    onConfirm,
    onCancel,
}: {
    visible: boolean;
    title: string;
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
            <Pressable style={dc.overlay} onPress={onCancel}>
                <Animated.View style={[dc.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <View style={dc.iconWrap}>
                            <Ionicons name="trash-outline" size={26} color={fg("#E53935")} />
                        </View>
                        <Text style={dc.title}>{t("common.confirmDelete")}</Text>
                        <Text style={dc.body} numberOfLines={2}>
                            "{title}"
                        </Text>
                        <View style={dc.btnRow}>
                            <Pressable
                                style={({ pressed }) => [dc.btn, dc.btnCancel, pressed && dc.btnPressed]}
                                onPress={onCancel}
                            >
                                <Text style={dc.btnCancelText}>{t("common.cancelBtn")}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [dc.btn, dc.btnDelete, pressed && dc.btnPressed]}
                                onPress={onConfirm}
                            >
                                <Text style={dc.btnDeleteText}>{t("common.deleteBtn")}</Text>
                            </Pressable>
                        </View>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const dc = themed({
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
        backgroundColor: "#FFF0F0",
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
    btnDelete: {
        backgroundColor: "#E53935",
    },
    btnCancelText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#374151",
    },
    btnDeleteText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#fff",
    },
});