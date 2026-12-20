import { View, TextInput, FlatList, Text, Pressable, Share, Alert, Modal, Animated, BackHandler, Platform, ActivityIndicator } from "react-native";
import * as ImagePicker from "expo-image-picker";
import React, { useMemo, useState, useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import CategoryChip from "../../src/components/ui/CategoryChip";
import ScreenshotCard from "../../src/components/list/ScreenshotCard";
import NativeAdCard from "../../src/components/list/NativeAdCard";
import { useVisibleAdKeys } from "../../src/hooks/useVisibleAdKeys";
import { injectAds } from "../../src/utils/injectAds";
import ItemActionsSheet from "../../src/components/ui/ItemActionsSheet";
import ItemOrganizeSheet, { type CategoryKey as OrganizeCategoryKey } from "../../src/components/ui/ItemOrganizeSheet";
import EdgeSwipeTabs from "../../src/components/ui/EdgeSwipeTabs";

import { useScreenshots } from "../../src/store/screenshots";
import { usePending } from "../../src/store/pending";
import { useFavorites } from "../../src/store/favorites";
import { useFolders } from "../../src/store/folders";
import { useTranslation } from "../../src/i18n/useTranslation";
import { useUndo } from "../../src/store/undo";
import { importPickedImages } from "../../src/utils/importPickedImages";
import type { CategoryKey } from "../../src/data/mockScreenshots";
import { useAdManager } from "../../src/hooks/useAdManager";
import { useVisibleDuplicates } from "../../src/hooks/useVisibleDuplicates";
import { useReminders } from "../../src/store/useReminders";
import { onFavoriteAdded } from "../../src/hooks/useInAppReview";
import { resolveFileUri } from "../../src/utils/assetUri";
import { fg, themed } from "../../src/theme/theme";
import { animateList } from "../../src/utils/layoutAnim";

const HOME_CATEGORY_KEYS: CategoryKey[] = ["shopping", "messages", "ideas", "documents", "other"];

export default function HomeScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { showUndo } = useUndo();
    const insets = useSafeAreaInsets();

    const [query, setQuery] = useState("");
    const [activeCategoryKey, setActiveCategoryKey] = useState<CategoryKey | "all">("all");

    const { screenshots, removeScreenshot, addScreenshot, updateScreenshotCategory, removeMultiple, restoreMultiple, saveMultipleLocally } = useScreenshots();
    const { duplicateCount } = useVisibleDuplicates();
    const { pending, removePending, addPending } = usePending();
    const { pendingCount } = usePending();

    const { favorites, addFavorite, removeFavorite, isFavorite } = useFavorites();
    const {
        customFolders,
        addScreenshotToFolder,
        removeScreenshotFromFolder,
        isScreenshotInFolder,
        removeScreenshotFromAllFolders,
        secretHiddenIds,
    } = useFolders();

    const { showQuickAd } = useAdManager();
    const { visibleAdKeys, onViewableItemsChanged, viewabilityConfig } = useVisibleAdKeys();
    const { reminders } = useReminders();
    const activeReminderCount = reminders.filter((r) => !r.completedAt && r.dueDate > Date.now()).length;
    const [importing, setImporting] = useState(false);

    // Galeriden elle ekle: sistem fotoğraf seçicisi (ek izin gerektirmez), çoklu seçim
    const handleAddFromGallery = async () => {
        if (importing) return;
        try {
            const res = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images"],
                allowsMultipleSelection: true,
                selectionLimit: 20,
                quality: 1,
            });
            if (res.canceled || res.assets.length === 0) return;

            setImporting(true);
            const items = await importPickedImages(res.assets);
            setImporting(false);

            if (items.length === 0) {
                Alert.alert(t("home.importFailed"));
                return;
            }
            animateList();
            [...items].reverse().forEach((item) => addScreenshot(item));
            const ids = items.map((i) => i.id);
            showUndo({
                message: t("home.importedCount", { count: items.length }),
                onUndo: () => {
                    animateList();
                    removeMultiple(ids);
                },
            });
        } catch {
            setImporting(false);
            Alert.alert(t("home.importFailed"));
        }
    };

    const [actionsVisible, setActionsVisible] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [organizeVisible, setOrganizeVisible] = useState(false);
    const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);

    // Gizli klasör PIN modal state
    const [pinModalVisible, setPinModalVisible] = useState(false);
    const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);
    const pendingScreenshotIdRef = useRef<string | null>(null);
    const [pinInput, setPinInput] = useState("");
    const [pinError, setPinError] = useState(false);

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

    const handleBulkDelete = () => {
        const ids = new Set(selectedIds);
        // Geri alma icin silinmeden onceki durum
        const deleted = screenshots
            .map((item, index) => ({
                item,
                index,
                wasFav: isFavorite(item.id),
                wasPending: pending.some((p) => p.id === item.id),
                folderIds: customFolders.filter((f) => f.screenshotIds.includes(item.id)).map((f) => f.id),
            }))
            .filter(({ item }) => ids.has(item.id));
        if (deleted.length === 0) return;

        animateList();
        deleted.forEach(({ item, wasFav }) => {
            if (wasFav) removeFavorite(item.id);
            removeScreenshotFromAllFolders(item.id);
            removePending(item.id);
        });
        removeMultiple([...ids]);
        exitSelectionMode();

        showUndo({
            message: t("common.deletedCount", { count: deleted.length }),
            durationMs: 4500,
            onUndo: () => {
                animateList();
                restoreMultiple(deleted);
                deleted.forEach(({ item, wasFav, wasPending, folderIds }) => {
                    if (wasFav) addFavorite(item);
                    if (wasPending) addPending(item);
                    folderIds.forEach((fid) => addScreenshotToFolder(fid, item.id));
                });
            },
        });
        // Geri al bildirimi bitince (4.5 sn); reklam onun ustune gelmesin
        setTimeout(() => { showQuickAd(); }, 5200);
    };

    const handleBulkSave = async () => {
        await saveMultipleLocally([...selectedIds]);
        exitSelectionMode();
    };

    const handleBulkFavorite = () => {
        let addedAny = false;
        selectedIds.forEach((id) => {
            const item = screenshots.find((s) => s.id === id);
            if (item && !isFavorite(id)) {
                addFavorite(item);
                addedAny = true;
            }
        });
        exitSelectionMode();
        if (addedAny) onFavoriteAdded();
        setTimeout(() => { showQuickAd(); }, 500);
    };

    const favoriteIdSet = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

    const selectedItem = useMemo(
        () => (selectedId ? screenshots.find((s) => s.id === selectedId) : undefined),
        [selectedId, screenshots]
    );

    const openActions = (id: string) => {
        setSelectedId(id);
        setActionsVisible(true);
    };

    const closeActions = () => {
        setActionsVisible(false);
        setSelectedId(null);
    };

    const toggleFavorite = (id: string) => {
        if (favoriteIdSet.has(id)) {
            removeFavorite(id);
            return;
        }
        const item = screenshots.find((s) => s.id === id);
        if (item) {
            addFavorite(item);
            onFavoriteAdded();
        }
    };

    const chipData = useMemo(() => {
        const data: Array<{ key: CategoryKey | "all"; label: string; count: number }> = [];

        data.push({ key: "all", label: t("categories.all"), count: screenshots.length });

        for (const key of HOME_CATEGORY_KEYS) {
            const count = screenshots.filter((s) => s.categoryKey === key).length;
            data.push({ key, label: t(`categories.${key}`), count });
        }

        return data;
    }, [screenshots, t]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();

        return screenshots.filter((item) => {
            if (secretHiddenIds.has(item.id)) return false;

            const matchCategory = activeCategoryKey === "all" || item.categoryKey === activeCategoryKey;

            const matchQuery =
                q.length === 0 ||
                item.title.toLowerCase().includes(q) ||
                item.categoryKey.toLowerCase().includes(q) ||
                (item.text ?? "").toLowerCase().includes(q) ||
                (item.note ?? "").toLowerCase().includes(q);

            return matchCategory && matchQuery;
        });
    }, [query, activeCategoryKey, screenshots, secretHiddenIds]);

    // Reklam slotlarını sınırla (en fazla 2): her slot ayrı istek demek
    const listData = useMemo(() => {
        let adCount = 0;
        return injectAds(filtered, 2).filter((i) => i.type !== "ad" || ++adCount <= 2);
    }, [filtered]);

    useEffect(() => {
        // noop - future use
    }, [t]);

    const handleDeleteFromSheet = () => {
        if (!selectedItem) return;
        setActionsVisible(false);
        setDeleteConfirmVisible(true);
    };

    const handleConfirmDelete = () => {
        if (!selectedItem) return;
        const item = selectedItem;
        const wasFav = isFavorite(item.id);
        const folderIds = customFolders.filter((f) => f.screenshotIds.includes(item.id)).map((f) => f.id);
        const wasPending = pending.some((p) => p.id === item.id);

        animateList();
        removeScreenshot(item.id);
        if (wasFav) removeFavorite(item.id);
        removePending(item.id);
        removeScreenshotFromAllFolders(item.id);

        showUndo({
            message: t("common.deletedItem", { title: item.title }),
            durationMs: 4500,
            onUndo: () => {
                animateList();
                addScreenshot(item);
                if (wasFav) addFavorite(item);
                folderIds.forEach((fid) => addScreenshotToFolder(fid, item.id));
                if (wasPending) addPending(item);
            },
        });

        setDeleteConfirmVisible(false);
        setSelectedId(null);
        setTimeout(() => { showQuickAd(); }, 5200);
    };

    const handleShareFromSheet = async () => {
        if (!selectedItem) return;
        try {
            await Share.share({
                message: Platform.OS === "ios" ? selectedItem.title : `${selectedItem.title}\n${selectedItem.image}`,
                url: Platform.OS === "ios" ? await resolveFileUri(selectedItem.localUri ?? selectedItem.image) : selectedItem.image,
            });
        } catch {
            Alert.alert(t("screenshotDetail.shareErrorTitle"), t("screenshotDetail.shareErrorMessage"));
        } finally {
            closeActions();
        }
    };

    const handleAddNoteFromSheet = () => {
        if (!selectedItem) return;
        router.push(`/screenshot/${selectedItem.id}?openNote=1`);
        closeActions();
    };

    const handleOpenOrganize = () => {
        if (!selectedItem) return;
        setActionsVisible(false);
        setOrganizeVisible(true);
    };

    const handleSelectCategory = (key: OrganizeCategoryKey) => {
        if (!selectedItem) return;

        updateScreenshotCategory(selectedItem.id, key as any);

        if (isFavorite(selectedItem.id)) {
            removeFavorite(selectedItem.id);
            addFavorite({ ...selectedItem, categoryKey: key as any });
        }
    };

    // Klasöre ekleme/çıkarma — gizli klasöre ekleme PIN gerektirir
    // selectedItem bu fonksiyon çağrıldığında ref aracılığıyla güvende tutulur
    const selectedIdRef = React.useRef<string | null>(null);
    selectedIdRef.current = selectedId;

    const doToggleInFolder = (folderId: string, screenshotId: string) => {
        const exists = isScreenshotInFolder(folderId, screenshotId);
        if (exists) removeScreenshotFromFolder(folderId, screenshotId);
        else addScreenshotToFolder(folderId, screenshotId);
    };

    const handleRequestToggleFolder = (folderId: string) => {
        const ssId = selectedIdRef.current;
        if (!ssId) return;

        const folder = customFolders.find((f) => f.id === folderId);
        if (!folder) return;

        const alreadyIn = isScreenshotInFolder(folderId, ssId);

        // Klasörden çıkarma — PIN gerekmez
        if (alreadyIn) {
            doToggleInFolder(folderId, ssId);
            return;
        }

        // Gizli klasöre ekleme — önce organize sheet'i kapat, sonra PIN sor
        // (İki Modal üst üste React Native'de Android'de sorun çıkarıyor)
        if (folder.isSecret && folder.pin) {
            setPendingFolderId(folderId);
            pendingScreenshotIdRef.current = ssId; // sync ref — state async olduğu için güvenilmez
            setPinInput("");
            setPinError(false);
            setOrganizeVisible(false);
            setTimeout(() => setPinModalVisible(true), 300);
            return;
        }

        // Normal klasör
        doToggleInFolder(folderId, ssId);
    };

    const handlePinSubmit = () => {
        const ssId = pendingScreenshotIdRef.current; // ref sync olduğu için güvenli
        if (!ssId || !pendingFolderId) return;
        const folder = customFolders.find((f) => f.id === pendingFolderId);
        if (!folder) return;

        if (pinInput === folder.pin) {
            setPinError(false);
            setPinModalVisible(false);
            setPinInput("");
            addScreenshotToFolder(pendingFolderId, ssId); // direkt store fonksiyonunu çağır
            setPendingFolderId(null);
            pendingScreenshotIdRef.current = null;
        } else {
            setPinError(true);
            setPinInput("");
        }
    };

    const handlePinCancel = () => {
        setPinModalVisible(false);
        setPinInput("");
        setPinError(false);
        setPendingFolderId(null);
        pendingScreenshotIdRef.current = null;
    };

    return (
        <EdgeSwipeTabs debug>
            <View style={styles.container}>
                <View style={[styles.topSection, { marginTop: Math.max(12, insets.top + 10) }]}>

                    {/* ── Header ── */}
                    <View style={styles.header}>
                        <View style={styles.headerIconWrap}>
                            <Ionicons name="layers-outline" size={20} color={fg("#2F80ED")} />
                        </View>
                        <View style={styles.headerTextWrap}>
                            <Text style={styles.headerBrand}><Text style={styles.headerBrandShot}>Snap</Text>Zia</Text>
                            <Text style={styles.headerSub}>{screenshots.length} {t("categories.all").toLowerCase()}</Text>
                        </View>
                        <View style={{ flex: 1 }} />
                        {selectionMode ? (
                            <Pressable onPress={exitSelectionMode} style={styles.cancelSelectionBtn}>
                                <Text style={styles.cancelSelectionText}>{t("common.cancel")}</Text>
                            </Pressable>
                        ) : (
                            <View style={{ flexDirection: "row", gap: 8 }}>
                            <Pressable
                                style={styles.reminderHeaderBtn}
                                onPress={handleAddFromGallery}
                                accessibilityLabel={t("home.addFromGallery")}
                            >
                                <Ionicons name="images-outline" size={20} color={fg("#111")} />
                            </Pressable>
                            <Pressable
                                style={styles.reminderHeaderBtn}
                                onPress={() => router.push("/reminders")}
                            >
                                <Ionicons name="alarm-outline" size={20} color={fg("#111")} />
                                {activeReminderCount > 0 && (
                                    <View style={styles.reminderHeaderBadge}>
                                        <Text style={styles.reminderHeaderBadgeText}>
                                            {activeReminderCount > 9 ? "9+" : activeReminderCount}
                                        </Text>
                                    </View>
                                )}
                            </Pressable>
                            </View>
                        )}
                    </View>

                    {pendingCount > 0 && (
                        <Pressable style={styles.pendingCard} onPress={() => router.push("/pending")}>
                            <View style={styles.pendingLeft}>
                                <View style={styles.pendingBadge}>
                                    <Text style={styles.pendingBadgeText}>{pendingCount}</Text>
                                </View>
                                <View>
                                    <Text style={styles.pendingTitle}>{t("home.newScreenshotsTitle")}</Text>
                                    <Text style={styles.pendingSubtitle}>
                                        {t("home.newScreenshotsSubtitle", { count: pendingCount })}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.pendingAction}>{t("home.edit")}</Text>
                        </Pressable>
                    )}

                    {duplicateCount > 0 && (
                        <Pressable style={styles.duplicateCard} onPress={() => router.push("/duplicates")}>
                            <View style={styles.pendingLeft}>
                                <View style={styles.duplicateBadge}>
                                    <Ionicons name="copy-outline" size={16} color="#fff" />
                                </View>
                                <View>
                                    <Text style={styles.pendingTitle}>{t("home.duplicateBannerTitle", { count: duplicateCount })}</Text>
                                    <Text style={styles.pendingSubtitle}>{t("home.duplicateBannerSubtitle")}</Text>
                                </View>
                            </View>
                            <Text style={styles.pendingAction}>{t("home.duplicateBannerAction")}</Text>
                        </Pressable>
                    )}

                    {/* ── Search bar ── */}
                    <View style={styles.searchWrapper}>
                        <TextInput
                            style={styles.searchInput}
                            placeholder={t("common.search")}
                            value={query}
                            onChangeText={setQuery}
                            placeholderTextColor="#8C8C8C"
                        />
                        <View style={styles.searchIconWrap}>
                            <Ionicons name="search" size={18} color={fg("#2F80ED")} />
                        </View>
                    </View>

                    <FlatList
                        data={chipData}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        keyExtractor={(item) => item.key}
                        renderItem={({ item }) => (
                            <CategoryChip
                                label={item.label}
                                count={item.count}
                                active={item.key === activeCategoryKey}
                                onPress={() => setActiveCategoryKey(item.key)}
                            />
                        )}
                        style={styles.chipList}
                    />
                </View>

                {filtered.length === 0 ? (
                    screenshots.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <Ionicons name="images-outline" size={48} color={fg("#C8D0E0")} />
                            <Text style={styles.emptyTitle}>{t("home.emptyTitle")}</Text>
                            <Text style={styles.emptyPermInfo}>
                                {Platform.OS === "ios" ? t("home.permissionGuideIos") : t("home.permissionGuide")}
                            </Text>
                            <View style={styles.emptySteps}>
                                <View style={styles.emptyStep}>
                                    <View style={styles.emptyStepNum}><Text style={styles.emptyStepNumText}>1</Text></View>
                                    <Text style={styles.emptyStepText}>
                                        {Platform.OS === "ios" ? t("home.permStep1Ios") : t("home.permStep1")}
                                    </Text>
                                </View>
                                <View style={styles.emptyStep}>
                                    <View style={styles.emptyStepNum}><Text style={styles.emptyStepNumText}>2</Text></View>
                                    <Text style={styles.emptyStepText}>
                                        {Platform.OS === "ios" ? t("home.permStep2Ios") : t("home.permStep2")}
                                    </Text>
                                </View>
                                <View style={styles.emptyStep}>
                                    <View style={styles.emptyStepNum}><Text style={styles.emptyStepNumText}>3</Text></View>
                                    <Text style={styles.emptyStepText}>
                                        {Platform.OS === "ios" ? t("home.permStep3Ios") : t("home.permStep3")}
                                    </Text>
                                </View>
                            </View>
                            <Pressable style={styles.emptyBtn} onPress={() => router.push("/settings")}>
                                <Ionicons name="scan-outline" size={18} color="#fff" />
                                <Text style={styles.emptyBtnText}>{t("home.emptyAction")}</Text>
                            </Pressable>
                            <Pressable style={styles.emptyLinkBtn} onPress={handleAddFromGallery}>
                                <Ionicons name="images-outline" size={16} color={fg("#2F80ED")} />
                                <Text style={styles.emptyLinkText}>{t("home.addFromGallery")}</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <Text style={styles.empty}>{t("home.emptyNoResults")}</Text>
                    )
                ) : (
                    <FlatList
                        data={listData}
                        keyExtractor={(item) => item.key}
                        renderItem={({ item }) => {
                            if (item.type === "ad") return <NativeAdCard slot={`home_${item.key}`} visible={visibleAdKeys.has(item.key)} />;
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
                                            favoriteActive={favoriteIdSet.has(ss.id)}
                                            onToggleFavorite={selectionMode ? undefined : toggleFavorite}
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
                        contentContainerStyle={styles.listContent}
                        initialNumToRender={4}
                        windowSize={3}
                        onViewableItemsChanged={onViewableItemsChanged}
                        viewabilityConfig={viewabilityConfig}
                                    />
                )}

                <Modal visible={importing} transparent animationType="fade" onRequestClose={() => {}}>
                    <View style={styles.importOverlay}>
                        <View style={styles.importCard}>
                            <ActivityIndicator color="#2F80ED" />
                            <Text style={styles.importText}>{t("home.importing")}</Text>
                        </View>
                    </View>
                </Modal>

                {selectionMode && (
                    <View style={[styles.bulkBar, { bottom: Math.max(16, insets.bottom + 16) }]}>
                        <View style={styles.bulkBarInner}>
                            <Text style={styles.bulkBarCount}>{t("common.selectedCount", { count: selectedIds.size })}</Text>
                            <View style={styles.bulkBtnRow}>
                                <Pressable style={styles.bulkBtn} onPress={handleBulkFavorite}>
                                    <View style={styles.bulkBtnIcon}>
                                        <Ionicons name="heart-outline" size={19} color={fg("#2F80ED")} />
                                    </View>
                                    <Text style={styles.bulkBtnText}>{t("actions.addToFavorites")}</Text>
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

                <ItemActionsSheet
                    visible={actionsVisible}
                    title={selectedItem?.title}
                    favoriteActive={selectedItem ? isFavorite(selectedItem.id) : false}
                    onClose={closeActions}
                    onToggleFavorite={() => {
                        if (selectedItem) toggleFavorite(selectedItem.id);
                        closeActions();
                    }}
                    onChangeCategory={handleOpenOrganize}
                    onAddNote={handleAddNoteFromSheet}
                    onShare={handleShareFromSheet}
                    onDelete={handleDeleteFromSheet}
                />

                <ItemOrganizeSheet
                    visible={organizeVisible}
                    onClose={() => setOrganizeVisible(false)}
                    categoryValue={(selectedItem?.categoryKey as any) ?? "other"}
                    onSelectCategory={handleSelectCategory}
                    folders={customFolders.map((f) => ({ id: f.id, title: f.title, isSecret: f.isSecret, pin: f.pin }))}
                    isInFolder={(folderId) => (selectedItem ? isScreenshotInFolder(folderId, selectedItem.id) : false)}
                    onToggleFolder={handleRequestToggleFolder}
                />

                <DeleteConfirmModal
                    visible={deleteConfirmVisible}
                    title={selectedItem?.title ?? ""}
                    onConfirm={handleConfirmDelete}
                    onCancel={() => setDeleteConfirmVisible(false)}
                />

                {/* Gizli Klasör PIN Modalı */}
                <Modal
                    visible={pinModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={handlePinCancel}
                >
                    <View style={pinStyles.overlay}>
                        <View style={pinStyles.box}>
                            <View style={pinStyles.iconWrap}>
                                <Ionicons name="lock-closed" size={28} color={fg("#374151")} />
                            </View>
                            <Text style={pinStyles.title}>
                                {customFolders.find((f) => f.id === pendingFolderId)?.title ?? ""}
                            </Text>
                            <Text style={pinStyles.subtitle}>
                                {t("folders.enterPin") ?? "4 haneli PIN kodunu gir"}
                            </Text>
                            <TextInput
                                style={[pinStyles.input, pinError && pinStyles.inputError]}
                                value={pinInput}
                                onChangeText={(v) => {
                                    if (v.length <= 4) setPinInput(v.replace(/[^0-9]/g, ""));
                                    setPinError(false);
                                }}
                                keyboardType="number-pad"
                                maxLength={4}
                                secureTextEntry
                                placeholder="••••"
                                placeholderTextColor="#BABFC6"
                                autoFocus
                            />
                            {pinError && (
                                <Text style={pinStyles.errorText}>
                                    {t("folders.wrongPin") ?? "Yanlış PIN. Tekrar dene."}
                                </Text>
                            )}
                            <View style={pinStyles.btnRow}>
                                <Pressable style={pinStyles.cancelBtn} onPress={handlePinCancel}>
                                    <Text style={pinStyles.cancelBtnText}>
                                        {t("common.cancel") ?? "İptal"}
                                    </Text>
                                </Pressable>
                                <Pressable
                                    style={[
                                        pinStyles.confirmBtn,
                                        pinInput.length !== 4 && pinStyles.confirmBtnDisabled,
                                    ]}
                                    onPress={handlePinSubmit}
                                    disabled={pinInput.length !== 4}
                                >
                                    <Text style={pinStyles.confirmBtnText}>
                                        {t("common.confirm") ?? "Giriş"}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </Modal>
            </View>
        </EdgeSwipeTabs>
    );
}

const styles = themed({
    container: { flex: 1, padding: 16, backgroundColor: "#FFF" },
    topSection: { marginBottom: 6 },

    // Header
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 14,
    },
    headerIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: "#EEF4FF",
        borderWidth: 1,
        borderColor: "#D6E4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    headerTextWrap: {
        gap: 1,
    },
    headerBrand: {
        fontSize: 26,
        fontWeight: "900",
        color: "#111",
        letterSpacing: -1,
    },
    headerBrandShot: {
        fontSize: 26,
        fontWeight: "900",
        color: "#2F80ED",
        letterSpacing: -1,
    },
    headerSub: {
        fontSize: 12,
        fontWeight: "600",
        color: "#9AA0A6",
    },

    pendingCard: {
        height: 62,
        borderRadius: 14,
        backgroundColor: "#EAF2FF",
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 10,
    },
    pendingLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
    pendingBadge: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: "#2F80ED",
        alignItems: "center",
        justifyContent: "center",
    },
    pendingBadgeText: { color: "#fff", fontWeight: "700" },
    pendingTitle: { fontWeight: "700", color: "#111" },
    pendingSubtitle: { color: "#4B5563", fontSize: 12 },
    pendingAction: { color: "#2F80ED", fontWeight: "700" },

    duplicateCard: {
        height: 62,
        borderRadius: 14,
        backgroundColor: "#FFF4EC",
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 10,
    },
    duplicateBadge: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: "#F97316",
        alignItems: "center",
        justifyContent: "center",
    },

    // Search
    searchWrapper: {
        height: 44,
        borderRadius: 12,
        backgroundColor: "#F7F8FA",
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 10,
        borderWidth: 1,
        borderColor: "#EEF0F3",
        overflow: "hidden",
    },
    searchInput: {
        flex: 1,
        height: "100%",
        paddingHorizontal: 14,
        fontSize: 14,
        color: "#111",
    },
    searchIconWrap: {
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderLeftWidth: 1,
        borderLeftColor: "#EEF0F3",
    },

    chipList: { marginBottom: 8 },

    empty: { textAlign: "center", color: "#888", marginTop: 20 },
    emptyWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
        paddingTop: 40,
        gap: 12,
    },
    emptyTitle: {
        fontSize: 17,
        fontWeight: "800",
        color: "#BCC5D6",
        textAlign: "center",
    },
    emptyPermInfo: {
        fontSize: 13,
        color: "#B0BAC8",
        textAlign: "center",
        lineHeight: 20,
        marginTop: 4,
    },
    emptyBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#2F80ED", borderRadius: 14, paddingHorizontal: 20, paddingVertical: 12, marginTop: 18 },
    emptyBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
    emptyLinkBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, marginTop: 6 },
    emptyLinkText: { color: "#2F80ED", fontWeight: "700", fontSize: 14 },
    importOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
    importCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16 },
    importText: { color: "#111", fontWeight: "700", fontSize: 14 },
    emptySteps: {
        width: "100%",
        marginTop: 16,
        gap: 10,
    },
    emptyStep: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: "#F5F7FB",
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    emptyStepNum: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: "#DDE4F0",
        alignItems: "center",
        justifyContent: "center",
    },
    emptyStepNumText: {
        fontSize: 12,
        fontWeight: "800",
        color: "#7A8BA8",
    },
    emptyStepText: {
        flex: 1,
        fontSize: 13,
        color: "#8A96A8",
        fontWeight: "500",
        lineHeight: 18,
    },
    listContent: { paddingBottom: 80 },

    cancelSelectionBtn: {
        marginLeft: "auto",
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: "#F0F4FF",
    },
    cancelSelectionText: {
        color: "#2F80ED",
        fontWeight: "700",
        fontSize: 14,
    },
    reminderHeaderBtn: {
        width: 38,
        height: 38,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        borderWidth: 1,
        borderColor: "#EEF0F3",
        alignItems: "center",
        justifyContent: "center",
    },
    reminderHeaderBadge: {
        position: "absolute",
        top: -4,
        right: -4,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: "#7C3AED",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 3,
        borderWidth: 1.5,
        borderColor: "#fff",
    },
    reminderHeaderBadgeText: {
        color: "#fff",
        fontSize: 9,
        fontWeight: "800",
    },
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
                        <Text style={dc.body} numberOfLines={2}>"{title}"</Text>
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
const pinStyles = themed({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.5)",
        alignItems: "center",
        justifyContent: "center",
    },
    box: {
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
    iconWrap: {
        width: 60,
        height: 60,
        borderRadius: 18,
        backgroundColor: "#F2F2F6",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 14,
    },
    title: {
        fontSize: 16,
        fontWeight: "700",
        color: "#111",
        marginBottom: 4,
        textAlign: "center",
    },
    subtitle: {
        fontSize: 13,
        color: "#88909A",
        marginBottom: 18,
        textAlign: "center",
    },
    input: {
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
    inputError: {
        borderColor: "#E74C3C",
        backgroundColor: "#FFF5F5",
    },
    errorText: {
        fontSize: 12,
        color: "#E74C3C",
        marginBottom: 8,
    },
    btnRow: {
        flexDirection: "row",
        gap: 10,
        marginTop: 12,
        width: "100%",
    },
    cancelBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: "#E5E7EB",
        alignItems: "center",
        justifyContent: "center",
    },
    cancelBtnText: {
        fontSize: 15,
        fontWeight: "600",
        color: "#374151",
    },
    confirmBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: "#374151",
        alignItems: "center",
        justifyContent: "center",
    },
    confirmBtnDisabled: {
        backgroundColor: "#D1D5DB",
    },
    confirmBtnText: {
        fontSize: 15,
        fontWeight: "600",
        color: "#fff",
    },
});