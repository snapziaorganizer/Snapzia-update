import { View, Text, Pressable, Modal, TextInput, Alert, ScrollView } from "react-native";
import * as Sharing from "expo-sharing";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState, useEffect, useRef } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Animated } from "react-native";

import { useFavorites } from "../../src/store/favorites";
import { useScreenshots } from "../../src/store/screenshots";
import { useFolders } from "../../src/store/folders";
import { usePending } from "../../src/store/pending";
import { useTranslation } from "../../src/i18n/useTranslation";
import { useUndo } from "../../src/store/undo";
import EmptyState from "../../src/components/ui/EmptyState";

import ItemOrganizeSheet, { type CategoryKey as OrganizeCategoryKey } from "../../src/components/ui/ItemOrganizeSheet";
import ImageViewerModal from "../../src/components/ui/ImageViewerModal";
import ScreenshotTextModal from "../../src/components/ui/ScreenshotTextModal";
import ScreenshotEditor from "../../src/components/editor/ScreenshotEditor";
// ── YENİ ──────────────────────────────────────────────────────────────────────
import ReminderSheet from "../../src/components/ui/ReminderSheet";
import { useReminders } from "../../src/store/useReminders";
import { showRewardedAd, useAdManager } from "../../src/hooks/useAdManager";
import { usePurchases } from "../../src/hooks/usePurchases";
import AssetImage from "../../src/components/ui/AssetImage";
import { detectUpcomingDate } from "../../src/utils/detectDate";
import { resolveFileUri } from "../../src/utils/assetUri";
import { bg, fg, themed } from "../../src/theme/theme";
import { tapHaptic } from "../../src/utils/haptics";
// ─────────────────────────────────────────────────────────────────────────────

function ActionRow({
    icon,
    label,
    rightText,
    danger,
    onPress,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    rightText?: string;
    danger?: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable style={[styles.actionRow, danger && styles.actionRowDanger]} onPress={onPress}>
            <View style={styles.actionLeft}>
                <View style={[styles.actionIconWrap, danger && styles.actionIconWrapDanger]}>
                    <Ionicons name={icon} size={18} color={danger ? fg("#B42318") : fg("#111")} />
                </View>
                <Text style={[styles.actionLabel, danger && styles.actionLabelDanger]}>{label}</Text>
            </View>

            <View style={styles.actionRight}>
                {!!rightText?.length && <Text style={styles.actionRightText}>{rightText}</Text>}
                <Ionicons name="chevron-forward" size={18} color={danger ? fg("#B42318") : fg("#9AA0A6")} />
            </View>
        </Pressable>
    );
}

function QuickButton({
    icon,
    label,
    tone = "dark",
    onPress,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    tone?: "blue" | "dark" | "red" | "purple";
    onPress: () => void;
}) {
    const toneStyle = tone === "blue" ? styles.quickBlue : tone === "red" ? styles.quickRed : tone === "purple" ? styles.quickPurple : styles.quickDark;

    return (
        <Pressable style={[styles.quickBtn, toneStyle]} onPress={onPress}>
            <Ionicons name={icon} size={18} color="#fff" />
            <Text style={styles.quickText} numberOfLines={1}>
                {label}
            </Text>
        </Pressable>
    );
}

export default function ScreenshotDetail() {
    const { id, openNote, fromSecret } = useLocalSearchParams();
    const screenshotId = String(id);

    const router = useRouter();
    const { t, language } = useTranslation();
    const { showUndo } = useUndo();
    const { showQuickAd } = useAdManager();
    const insets = useSafeAreaInsets();

    const [tempNote, setTempNote] = useState("");
    const [noteModalVisible, setNoteModalVisible] = useState(false);

    const [organizeVisible, setOrganizeVisible] = useState(false);
    const [imageViewerVisible, setImageViewerVisible] = useState(false);
    const [textModalVisible, setTextModalVisible] = useState(false);
    const [editorVisible, setEditorVisible] = useState(false);

    const [renameVisible, setRenameVisible] = useState(false);
    const [tempTitle, setTempTitle] = useState("");

    const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);

    // ── YENİ: Reminder state ──────────────────────────────────────────────────
    const [reminderSheetVisible, setReminderSheetVisible] = useState(false);
    const [noQuotaModalVisible, setNoQuotaModalVisible] = useState(false);
    const [rewardedLoading, setRewardedLoading] = useState(false);
    const [status, setStatus] = useState<{ type: "success" | "error"; title: string; message?: string } | null>(null);
    const { reminders, getRemindersForScreenshot, incrementQuota, setQuotaUnlimited } = useReminders();
    const { isPremium, purchase, isLoading: purchaseLoading } = usePurchases();
    const screenshotReminders = useMemo(
        () => getRemindersForScreenshot(screenshotId),
        [screenshotId, reminders, getRemindersForScreenshot]
    );
    const hasActiveReminder = screenshotReminders.filter((r) => r.dueDate > Date.now()).length > 0;

    // Premium ise kotayı sınırsız yap
    useEffect(() => {
        if (isPremium) setQuotaUnlimited();
    }, [isPremium]);
    // ─────────────────────────────────────────────────────────────────────────

    const { addFavorite, removeFavorite, isFavorite, addFavorite: addFav, removeFavorite: rmFav } = useFavorites();
    const {
        findScreenshot,
        updateScreenshotNote,
        removeScreenshot,
        addScreenshot,
        updateScreenshotCategory,
        updateScreenshotTitle,
        saveScreenshotLocally,
    } = useScreenshots();

    const { pending, removePending, addPending } = usePending();
    const {
        removeScreenshotFromAllFolders,
        customFolders,
        addScreenshotToFolder,
        isScreenshotInFolder,
        removeScreenshotFromFolder,
    } = useFolders();

    const item = useMemo(() => findScreenshot(screenshotId), [screenshotId, findScreenshot]);
    const favoriteActive = isFavorite(screenshotId);

    // Gizli klasördeki görüntü, klasörün kilidi açılarak gelinmediyse (bildirim, hatırlatma vb.)
    // doğrudan açılmaz; PIN/parmak izi ekranı olan klasöre yönlendirilir.
    const secretFolder = customFolders.find((f) => f.isSecret && f.screenshotIds.includes(screenshotId));
    const locked = !!secretFolder && fromSecret !== "1";
    useEffect(() => {
        if (locked && secretFolder) router.replace(`/folders/${encodeURIComponent(secretFolder.title)}`);
    }, [locked, secretFolder?.title]);

    // Metinde gelecek bir tarih varsa hatirlatici oner
    const detectedDate = useMemo(
        () => detectUpcomingDate(item?.text, { createdAt: item?.createdAt, language }),
        [item?.text, item?.createdAt, language]
    );
    const [suggestedDate, setSuggestedDate] = useState<Date | null>(null);

    useEffect(() => {
        setTempNote(item?.note ?? "");
        setTempTitle(item?.title ?? "");
    }, [item?.note, item?.title]);

    useEffect(() => {
        if (String(openNote) === "1") {
            setTimeout(() => {
                setTempNote(item?.note ?? "");
                setNoteModalVisible(true);
            }, 0);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const [saving, setSaving] = useState(false);

    const handleSaveLocally = async () => {
        if (!item || item.localUri || saving) return;
        setSaving(true);
        const success = await saveScreenshotLocally(item.id);
        setSaving(false);
        if (!success) Alert.alert(t("common.errorTitle"), t("common.saveFailed"));
    };

    const saveNote = () => {
        updateScreenshotNote(screenshotId, tempNote.trim());
        setNoteModalVisible(false);
    };

    const toggleFavorite = () => {
        if (!item) return;
        tapHaptic();
        favoriteActive ? removeFavorite(item.id) : addFavorite(item);
    };

    const handleSystemShare = async () => {
        if (!item?.image) {
            Alert.alert(t("common.errorTitle"), t("common.notFoundDesc"));
            return;
        }

        try {
            const isAvailable = await Sharing.isAvailableAsync();
            if (!isAvailable) {
                Alert.alert(t("screenshotDetail.shareErrorTitle"), t("screenshotDetail.shareErrorMessage"));
                return;
            }

            await Sharing.shareAsync(await resolveFileUri(item.localUri ?? item.image), {
                mimeType: "image/jpeg",
                dialogTitle: item.title,
            });
        } catch {
            Alert.alert(t("screenshotDetail.shareErrorTitle"), t("screenshotDetail.shareErrorMessage"));
        }
    };

    const handleDelete = () => {
        if (!item) return;
        setDeleteConfirmVisible(true);
    };

    const confirmDelete = () => {
        if (!item) return;

        const snapItem = item;
        const wasFav = isFavorite(item.id);
        const folderIds = customFolders.filter((f) => f.screenshotIds.includes(item.id)).map((f) => f.id);
        const wasPending = pending.some((p) => p.id === item.id);

        removeScreenshot(item.id);
        if (wasFav) rmFav(item.id);
        removePending(item.id);
        removeScreenshotFromAllFolders(item.id);

        showUndo({
            message: t("common.deleted"),
            durationMs: 4500,
            onUndo: () => {
                addScreenshot(snapItem);
                if (wasFav) addFav(snapItem);
                folderIds.forEach((fid) => addScreenshotToFolder(fid, snapItem.id));
                if (wasPending) addPending(snapItem);
            },
        });

        setDeleteConfirmVisible(false);
        setTimeout(() => { showQuickAd(); }, 500);
        router.back();
    };

    const openOrganize = () => {
        if (!item) return;
        setOrganizeVisible(true);
    };

    const handleSelectCategory = (key: OrganizeCategoryKey) => {
        if (!item) return;
        updateScreenshotCategory(item.id, key as any);

        if (isFavorite(item.id)) {
            rmFav(item.id);
            addFav({ ...item, categoryKey: key as any });
        }
    };

    const toggleInFolder = (folderId: string) => {
        const exists = isScreenshotInFolder(folderId, screenshotId);
        if (exists) removeScreenshotFromFolder(folderId, screenshotId);
        else addScreenshotToFolder(folderId, screenshotId);
    };

    const openRename = () => {
        if (!item) return;
        setTempTitle(item.title ?? "");
        setRenameVisible(true);
    };

    const saveRename = () => {
        if (!item) return;
        const next = tempTitle.trim();

        if (!next.length) {
            Alert.alert(t("common.errorTitle"), t("common.requiredField"));
            return;
        }

        updateScreenshotTitle(item.id, next);

        if (isFavorite(item.id)) {
            rmFav(item.id);
            addFav({ ...item, title: next });
        }

        setRenameVisible(false);
    };

    if (locked) return <View style={styles.container} />;

    if (!item) {
        return (
            <View style={[styles.container, { paddingTop: Math.max(44, insets.top + 8) }]}>
                <View style={styles.topBar}>
                    <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={10}>
                        <Ionicons name="chevron-back" size={22} color={fg("#111")} />
                    </Pressable>

                    <Text style={styles.topTitle}>{t("screenshotDetail.title")}</Text>

                    <View style={styles.iconBtnPlaceholder} />
                </View>

                <EmptyState title={t("common.notFoundTitle")} description={t("common.notFoundDesc")} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={[styles.topBar, { marginTop: Math.max(44, insets.top + 8) }]}>
                <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={10}>
                    <Ionicons name="chevron-back" size={22} color={fg("#111")} />
                </Pressable>

                <Text style={styles.topTitle}>{t("screenshotDetail.title")}</Text>

                <View style={styles.iconBtnPlaceholder} />
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingBottom: Math.max(26, insets.bottom + 16),
                }}
            >
                <Pressable style={styles.imageCard} onPress={() => setImageViewerVisible(true)}>
                    <AssetImage source={{ uri: item.localUri ?? item.image }} style={styles.image} resizeMode="cover" />
                    <View style={styles.imageOverlay}>
                        <Ionicons name="expand-outline" size={16} color="#fff" />
                        <Text style={styles.imageOverlayText}>{t("common.tapToView")}</Text>
                    </View>
                </Pressable>

                <Text style={styles.title} numberOfLines={2}>
                    {item.title}
                </Text>

                <Pressable style={styles.categoryRow} onPress={openOrganize}>
                    <View style={styles.categoryLeft}>
                        <Text style={styles.categoryLabel}>{t("screenshotDetail.category")}</Text>
                        <View style={styles.categoryChip}>
                            <Ionicons name="pricetag-outline" size={14} color={fg("#2F80ED")} />
                            <Text style={styles.categoryChipText}>{t(`categories.${item.categoryKey}`)}</Text>
                        </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />
                </Pressable>

                {!!item.note?.length && (
                    <View style={styles.noteBox}>
                        <View style={styles.noteIcon}>
                            <Ionicons name="document-text-outline" size={16} color={fg("#2F80ED")} />
                        </View>
                        <Text style={styles.noteText}>{item.note}</Text>
                    </View>
                )}

                {detectedDate && !hasActiveReminder && (
                    <Pressable
                        style={styles.suggestBox}
                        onPress={() => {
                            setSuggestedDate(detectedDate);
                            setReminderSheetVisible(true);
                        }}
                    >
                        <Ionicons name="sparkles-outline" size={18} color={fg("#7C3AED")} />
                        <Text style={styles.suggestText}>
                            {t("reminders.suggestDate", {
                                date: detectedDate.toLocaleString(language, {
                                    day: "numeric",
                                    month: "long",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                }),
                            })}
                        </Text>
                        <Ionicons name="chevron-forward" size={18} color={fg("#7C3AED")} />
                    </Pressable>
                )}

                {/* ── YENİ: Aktif reminder badge ───────────────────────────── */}
                {hasActiveReminder && (
                    <View style={styles.reminderBadge}>
                        <Ionicons name="alarm" size={14} color={fg("#7C3AED")} />
                        <Text style={styles.reminderBadgeText}>
                            {t("reminders.activeReminder", { count: screenshotReminders.length })}
                        </Text>
                        <Pressable onPress={() => router.push("/reminders")} hitSlop={8}>
                            <Text style={styles.reminderBadgeLink}>{t("reminders.viewAll")}</Text>
                        </Pressable>
                    </View>
                )}
                {/* ──────────────────────────────────────────────────────────── */}

                <Text style={styles.sectionTitle}>{t("common.actions")}</Text>
                <View style={styles.quickRow}>
                    <QuickButton icon="share-outline" label={t("screenshotDetail.share")} tone="blue" onPress={handleSystemShare} />
                    <QuickButton
                        icon={favoriteActive ? "heart" : "heart-outline"}
                        label={favoriteActive ? t("actions.removeFromFavorites") : t("actions.addToFavorites")}
                        tone={favoriteActive ? "red" : "dark"}
                        onPress={toggleFavorite}
                    />
                </View>
                <View style={[styles.quickRow, { marginTop: 10 }]}>
                    <QuickButton
                        icon="alarm-outline"
                        label={t("reminders.addReminder")}
                        tone="purple"
                        onPress={() => {
                            setSuggestedDate(null);
                            setReminderSheetVisible(true);
                        }}
                    />
                </View>
                <View style={[styles.quickRow, { marginTop: 10 }]}>
                    <QuickButton
                        icon="copy-outline"
                        label={t("screenshotDetail.copyText")}
                        tone="dark"
                        onPress={() => setTextModalVisible(true)}
                    />
                    <QuickButton
                        icon="crop-outline"
                        label={t("editor.open")}
                        tone="blue"
                        onPress={() => setEditorVisible(true)}
                    />
                </View>

                <Text style={styles.sectionTitle}>{t("common.manage")}</Text>
                <View style={styles.actionGroup}>
                    <ActionRow icon="create-outline" label={t("actions.rename")} onPress={openRename} />
                    <ActionRow icon="document-text-outline" label={t("screenshotDetail.viewTextOrAddNote")} onPress={() => setNoteModalVisible(true)} />
                    <ActionRow icon="options-outline" label={t("actions.organize")} onPress={openOrganize} />
                    <ActionRow
                        icon={item.localUri ? "cloud-done-outline" : saving ? "cloud-upload-outline" : "save-outline"}
                        label={item.localUri ? t("actions.savedLocally") : saving ? t("actions.saving") : t("actions.saveLocally")}
                        rightText={item.localUri ? "✓" : undefined}
                        onPress={handleSaveLocally}
                    />
                    <ActionRow icon="trash-outline" label={t("common.delete")} danger onPress={handleDelete} />
                </View>
            </ScrollView>

            <ItemOrganizeSheet
                visible={organizeVisible}
                onClose={() => setOrganizeVisible(false)}
                categoryValue={(item.categoryKey as any) ?? "other"}
                onSelectCategory={handleSelectCategory}
                folders={customFolders.map((f) => ({ id: f.id, title: f.title }))}
                isInFolder={(folderId) => isScreenshotInFolder(folderId, screenshotId)}
                onToggleFolder={toggleInFolder}
            />

            <ImageViewerModal visible={imageViewerVisible} uri={item.localUri ?? item.image} onClose={() => setImageViewerVisible(false)} />

            <ScreenshotTextModal
                visible={textModalVisible}
                uri={item.localUri ?? item.image}
                fallbackText={item.text}
                onClose={() => setTextModalVisible(false)}
            />

            <ScreenshotEditor visible={editorVisible} item={item} onClose={() => setEditorVisible(false)} />

            {/* ── YENİ: Reminder Sheet ──────────────────────────────────────── */}
            <ReminderSheet
                visible={reminderSheetVisible}
                defaultDate={suggestedDate}
                screenshotId={screenshotId}
                screenshotUri={item.localUri ?? item.image}
                defaultTitle={item.title ?? ""}
                onClose={() => setReminderSheetVisible(false)}
                onNoQuota={() => {
                    setReminderSheetVisible(false);
                    setNoQuotaModalVisible(true);
                }}
                onSuccess={() => {
                    // Sheet kapanırken iki Modal çakışmasın (Android)
                    setTimeout(() => setStatus({ type: "success", title: t("reminders.savedSuccess") }), 300);
                }}
            />

            {/* ── YENİ: No Quota Modal ──────────────────────────────────────── */}
            <Modal
                visible={noQuotaModalVisible}
                transparent
                animationType="fade"
                presentationStyle="overFullScreen"
                statusBarTranslucent
                onRequestClose={() => setNoQuotaModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={{ alignItems: "center", marginBottom: 12 }}>
                            <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: bg("#EEF4FF"), alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
                                <Ionicons name="ticket-outline" size={26} color={fg("#2F80ED")} />
                            </View>
                            <Text style={[styles.modalTitle, { textAlign: "center" }]}>{t("reminders.noQuotaTitle")}</Text>
                            <Text style={{ color: fg("#6B7280"), fontSize: 13, textAlign: "center", marginTop: 4 }}>
                                {t("reminders.noQuotaBody")}
                            </Text>
                        </View>

                        {/* Video izle → +2 hak */}
                        <Pressable
                            style={[styles.modalBtn, styles.save, { marginBottom: 10, flexDirection: "row", gap: 8 }, rewardedLoading && { opacity: 0.6 }]}
                            disabled={rewardedLoading || purchaseLoading}
                            onPress={async () => {
                                setRewardedLoading(true);
                                const rewarded = await showRewardedAd(() => {
                                    incrementQuota(2);
                                });
                                setRewardedLoading(false);
                                if (rewarded) {
                                    setNoQuotaModalVisible(false);
                                    setReminderSheetVisible(true);
                                } else {
                                    setNoQuotaModalVisible(false);
                                    setTimeout(() => setStatus({ type: "error", title: t("common.errorTitle"), message: t("reminders.rewardedFailed") }), 300);
                                }
                            }}
                        >
                            <Ionicons name="play-circle-outline" size={18} color="#fff" />
                            <Text style={[styles.modalBtnText, { color: "#fff" }]}>
                                {rewardedLoading ? t("common.loading") : t("reminders.watchAd")}
                            </Text>
                        </Pressable>

                        {/* Premium al → sınırsız */}
                        <Pressable
                            style={[styles.modalBtn, { backgroundColor: bg("#7C3AED"), flexDirection: "row", gap: 8, marginBottom: 10 }, purchaseLoading && { opacity: 0.6 }]}
                            disabled={rewardedLoading || purchaseLoading}
                            onPress={async () => {
                                const result = await purchase();
                                if (result.success) {
                                    setQuotaUnlimited();
                                    setNoQuotaModalVisible(false);
                                    setReminderSheetVisible(true);
                                } else if (result.error !== "cancelled") {
                                    setNoQuotaModalVisible(false);
                                    setTimeout(() => setStatus({ type: "error", title: t("common.errorTitle"), message: t("reminders.purchaseFailed") }), 300);
                                }
                            }}
                        >
                            <Ionicons name="infinite-outline" size={18} color="#fff" />
                            <Text style={[styles.modalBtnText, { color: "#fff" }]}>
                                {purchaseLoading ? t("common.loading") : t("reminders.getPremium")}
                            </Text>
                        </Pressable>

                        <Pressable
                            style={[styles.modalBtn, styles.cancel]}
                            onPress={() => setNoQuotaModalVisible(false)}
                        >
                            <Text style={styles.modalBtnText}>{t("common.close")}</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>
            {/* ─────────────────────────────────────────────────────────────── */}

            {/* Rename Modal */}
            <Modal
                visible={renameVisible}
                transparent
                animationType="fade"
                presentationStyle="overFullScreen"
                statusBarTranslucent
                onRequestClose={() => setRenameVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t("actions.rename")}</Text>

                        <TextInput
                            style={styles.modalInput}
                            value={tempTitle}
                            onChangeText={setTempTitle}
                            placeholder={t("actions.renamePlaceholder")}
                            autoCapitalize="none"
                        />

                        <View style={styles.modalActions}>
                            <Pressable style={[styles.modalBtn, styles.cancel, { flex: 1 }]} onPress={() => setRenameVisible(false)}>
                                <Text style={styles.modalBtnText}>{t("common.cancel")}</Text>
                            </Pressable>
                            <Pressable style={[styles.modalBtn, styles.save, { flex: 1 }]} onPress={saveRename}>
                                <Text style={[styles.modalBtnText, { color: "#fff" }]}>{t("common.save")}</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Note Modal */}
            <Modal
                visible={noteModalVisible}
                transparent
                animationType="fade"
                presentationStyle="overFullScreen"
                statusBarTranslucent
                onRequestClose={() => setNoteModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t("screenshotDetail.noteTitle")}</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 110 }]}
                            placeholder={t("screenshotDetail.notePlaceholder")}
                            multiline
                            value={tempNote}
                            onChangeText={setTempNote}
                        />
                        <View style={styles.modalActions}>
                            <Pressable style={[styles.modalBtn, styles.cancel, { flex: 1 }]} onPress={() => setNoteModalVisible(false)}>
                                <Text style={styles.modalBtnText}>{t("common.cancel")}</Text>
                            </Pressable>
                            <Pressable style={[styles.modalBtn, styles.save, { flex: 1 }]} onPress={saveNote}>
                                <Text style={[styles.modalBtnText, { color: "#fff" }]}>{t("common.save")}</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Status Modal (reminder başarı / hata) */}
            <StatusModal status={status} onClose={() => setStatus(null)} />

            {/* Delete Confirm Modal */}
            <DeleteConfirmModal
                visible={deleteConfirmVisible}
                title={item.title ?? ""}
                onConfirm={confirmDelete}
                onCancel={() => setDeleteConfirmVisible(false)}
            />
        </View>
    );
}

const styles = themed({
    container: { flex: 1, backgroundColor: "#fff", paddingHorizontal: 16 },

    topBar: {
        marginTop: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 14,
    },
    topTitle: { fontSize: 16, fontWeight: "800", color: "#111" },
    iconBtnPlaceholder: { width: 38, height: 38 },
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

    imageCard: {
        borderRadius: 18,
        overflow: "hidden",
        backgroundColor: "#F7F8FA",
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    image: { width: "100%", height: 280, backgroundColor: "#E5E7EB" },
    imageOverlay: {
        position: "absolute",
        left: 12,
        bottom: 12,
        backgroundColor: "rgba(0,0,0,0.45)",
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 999,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    imageOverlayText: { color: "#fff", fontWeight: "800", fontSize: 12 },

    title: { marginTop: 14, fontSize: 18, fontWeight: "900", color: "#111" },

    categoryRow: {
        marginTop: 10,
        minHeight: 62,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        borderWidth: 1,
        borderColor: "#EEF0F3",
        paddingHorizontal: 14,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    categoryLeft: { flex: 1, gap: 8 },
    categoryLabel: { color: "#6B7280", fontWeight: "900", fontSize: 12 },
    categoryChip: {
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: "#EEF4FF",
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: "#D6E4FF",
    },
    suggestBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginTop: 10,
        padding: 14,
        borderRadius: 14,
        backgroundColor: "#F3EEFF",
    },
    suggestText: { flex: 1, fontSize: 13, fontWeight: "800", color: "#5B21B6" },
    categoryChipText: { color: "#2F80ED", fontWeight: "900", fontSize: 12 },

    noteBox: {
        marginTop: 10,
        flexDirection: "row",
        gap: 10,
        backgroundColor: "#EEF4FF",
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: "#D6E4FF",
    },
    noteIcon: {
        width: 32,
        height: 32,
        borderRadius: 12,
        backgroundColor: "#fff",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "rgba(0,0,0,0.06)",
    },
    noteText: { flex: 1, color: "#1F2937", fontSize: 13, fontWeight: "600", lineHeight: 18 },

    // ── YENİ ────────────────────────────────────────────────────────────────
    reminderBadge: {
        marginTop: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: "#F5F0FF",
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: "#E4D9FF",
    },
    reminderBadgeText: { flex: 1, color: "#7C3AED", fontSize: 13, fontWeight: "700" },
    reminderBadgeLink: { fontSize: 12, fontWeight: "800", color: "#7C3AED", textDecorationLine: "underline" },
    // ────────────────────────────────────────────────────────────────────────

    sectionTitle: { marginTop: 16, marginBottom: 10, fontSize: 13, fontWeight: "900", color: "#6B7280" },

    quickRow: { flexDirection: "row", gap: 10 },
    quickBtn: {
        flex: 1,
        height: 48,
        borderRadius: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    quickText: { color: "#fff", fontWeight: "900", fontSize: 13 },
    quickBlue: { backgroundColor: "#2F80ED" },
    quickDark: { backgroundColor: "#111" },
    quickRed: { backgroundColor: "#E74C3C" },
    quickPurple: { backgroundColor: "#7C3AED" },

    actionGroup: { gap: 10 },

    actionRow: {
        height: 56,
        borderRadius: 16,
        backgroundColor: "#fff",
        borderWidth: 1,
        borderColor: "#EEF0F3",
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    actionRowDanger: { backgroundColor: "#FFF1F1", borderColor: "#FEE4E2" },

    actionLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, paddingRight: 12 },
    actionIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    actionIconWrapDanger: { backgroundColor: "#fff" },

    actionLabel: { fontSize: 14, fontWeight: "900", color: "#111", flex: 1 },
    actionLabelDanger: { color: "#B42318" },

    actionRight: { flexDirection: "row", alignItems: "center", gap: 8 },
    actionRightText: { color: "#6B7280", fontWeight: "800", fontSize: 12 },

    modalOverlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.35)",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
    },
    modalCard: { width: "100%", backgroundColor: "#fff", borderRadius: 14, padding: 16 },
    modalTitle: { color: "#111", fontSize: 16, fontWeight: "900", marginBottom: 10 },
    modalInput: { color: "#111",
        height: 46,
        borderWidth: 1,
        borderColor: "#E5E7EB",
        borderRadius: 12,
        padding: 10,
        marginBottom: 12,
    },
    modalActions: { flexDirection: "row", gap: 10 },
    modalBtn: {
        height: 48,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
    },
    cancel: { backgroundColor: "#EDEFF2" },
    save: { backgroundColor: "#2F80ED" },
    modalBtnText: { color: "#111", fontWeight: "800" },
});

// ── Status Modal ─────────────────────────────────────────────────────────────

function StatusModal({
    status,
    onClose,
}: {
    status: { type: "success" | "error"; title: string; message?: string } | null;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;
    const visible = !!status;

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

    if (!status) return null;
    const ok = status.type === "success";

    return (
        <Modal transparent animationType="none" visible statusBarTranslucent onRequestClose={onClose}>
            <Pressable style={del.overlay} onPress={onClose}>
                <Animated.View style={[del.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable style={{ width: "100%" }} onPress={() => {}}>
                        <View style={[del.iconWrap, { backgroundColor: ok ? bg("#F5F0FF") : bg("#FFF0F0") }]}>
                            <Ionicons
                                name={ok ? "checkmark-circle-outline" : "alert-circle-outline"}
                                size={28}
                                color={ok ? fg("#7C3AED") : fg("#E53935")}
                            />
                        </View>
                        <Text style={del.title}>{status.title}</Text>
                        {!!status.message && <Text style={del.body}>{status.message}</Text>}
                        {!status.message && <View style={{ height: 16 }} />}
                        <Pressable
                            style={({ pressed }) => [
                                del.btn,
                                { flex: 0, alignSelf: "stretch", backgroundColor: ok ? "#7C3AED" : "#E53935" },
                                pressed && del.btnPressed,
                            ]}
                            onPress={onClose}
                        >
                            <Text style={del.btnDeleteText}>{t("common.close")}</Text>
                        </Pressable>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

// ── Delete Confirm Modal ─────────────────────────────────────────────────────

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
    }, [visible, opacityAnim, scaleAnim]);

    if (!visible) return null;

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={onCancel}>
            <Pressable style={del.overlay} onPress={onCancel}>
                <Animated.View style={[del.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => {}}>
                        <View style={del.iconWrap}>
                            <Ionicons name="trash-outline" size={26} color={fg("#E53935")} />
                        </View>
                        <Text style={del.title}>{t("common.confirmDelete")}</Text>
                        <Text style={del.body} numberOfLines={2}>
                            "{title}"
                        </Text>
                        <View style={del.btnRow}>
                            <Pressable
                                style={({ pressed }) => [del.btn, del.btnCancel, pressed && del.btnPressed]}
                                onPress={onCancel}
                            >
                                <Text style={del.btnCancelText}>{t("common.cancelBtn")}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [del.btn, del.btnDelete, pressed && del.btnPressed]}
                                onPress={onConfirm}
                            >
                                <Text style={del.btnDeleteText}>{t("common.deleteBtn")}</Text>
                            </Pressable>
                        </View>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const del = themed({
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