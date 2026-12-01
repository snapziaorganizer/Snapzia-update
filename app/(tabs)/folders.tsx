import { View, Text, Pressable, FlatList, Modal, TextInput, Animated, Switch } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState, useRef, useEffect } from "react";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useFolders } from "../../src/store/folders";
import { useScreenshots } from "../../src/store/screenshots";
import { useTranslation } from "../../src/i18n/useTranslation";
import { useAdManager } from "../../src/hooks/useAdManager";
import type { CategoryKey } from "../../src/data/mockScreenshots";
import EdgeSwipeTabs from "../../src/components/ui/EdgeSwipeTabs";
import FolderCard from "../../src/components/list/FolderCard";
import { bg, fg, themed } from "../../src/theme/theme";

type Folder = {
    id: string;
    title: string;
    count: number;
    isCustom: boolean;
    isSecret: boolean;
    routeName: string;
    kind: "all" | "auto" | "custom";
    key: string;
};

const AUTO_KEYS: CategoryKey[] = ["shopping", "messages", "ideas", "documents", "other"];

function getAutoIcon(key: CategoryKey): keyof typeof Ionicons.glyphMap {
    if (key === "shopping") return "cart-outline";
    if (key === "messages") return "chatbubble-ellipses-outline";
    if (key === "ideas") return "bulb-outline";
    if (key === "documents") return "document-text-outline";
    return "images-outline";
}

// ── PIN Modal ──────────────────────────────────────────────────────────────────
function PinModal({
    visible,
    title,
    subtitle,
    error,
    step,
    onClose,
    onConfirm,
}: {
    visible: boolean;
    title: string;
    subtitle: string;
    error?: string;
    step?: string;
    onClose: () => void;
    onConfirm: (pin: string) => void;
}) {
    const { t } = useTranslation();
    const [pin, setPin] = useState("");
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            setPin("");
            scaleAnim.setValue(0.85);
            opacityAnim.setValue(0);
            Animated.parallel([
                Animated.spring(scaleAnim, { toValue: 1, damping: 18, stiffness: 200, useNativeDriver: true }),
                Animated.timing(opacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
            ]).start();
        }
    }, [visible]);

    // Adım değişince (set → confirm veya hata sonrası set'e dönünce) pin'i sıfırla
    useEffect(() => {
        if (visible) setPin("");
    }, [step]);

    const handleDigit = (d: string) => {
        if (pin.length >= 4) return;
        const next = pin + d;
        setPin(next);
        if (next.length === 4) {
            setTimeout(() => onConfirm(next), 100);
        }
    };

    const handleDelete = () => setPin((p) => p.slice(0, -1));

    if (!visible) return null;

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={onClose}>
            <Pressable style={pinStyles.overlay} onPress={onClose}>
                <Animated.View style={[pinStyles.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <View style={pinStyles.lockWrap}>
                            <Ionicons name="lock-closed" size={26} color={fg("#7C3AED")} />
                        </View>
                        <Text style={pinStyles.title}>{title}</Text>
                        <Text style={pinStyles.subtitle}>{subtitle}</Text>

                        {/* PIN dots */}
                        <View style={pinStyles.dotsRow}>
                            {[0, 1, 2, 3].map((i) => (
                                <View
                                    key={i}
                                    style={[pinStyles.dot, i < pin.length && pinStyles.dotFilled]}
                                />
                            ))}
                        </View>

                        {!!error && <Text style={pinStyles.errorText}>{error}</Text>}

                        {/* Numpad */}
                        <View style={pinStyles.numpad}>
                            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((key) => (
                                <Pressable
                                    key={key}
                                    style={({ pressed }) => [
                                        pinStyles.numKey,
                                        key === "" && pinStyles.numKeyEmpty,
                                        pressed && key !== "" && pinStyles.numKeyPressed,
                                    ]}
                                    onPress={() => {
                                        if (key === "del") handleDelete();
                                        else if (key !== "") handleDigit(key);
                                    }}
                                    disabled={key === ""}
                                >
                                    {key === "del" ? (
                                        <Ionicons name="backspace-outline" size={20} color={fg("#374151")} />
                                    ) : (
                                        <Text style={pinStyles.numKeyText}>{key}</Text>
                                    )}
                                </Pressable>
                            ))}
                        </View>

                        <Pressable style={pinStyles.cancelBtn} onPress={onClose}>
                            <Text style={pinStyles.cancelText}>{t("common.cancel")}</Text>
                        </Pressable>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

// ── Folder Type Picker Modal ───────────────────────────────────────────────────
function FolderTypePicker({
    visible,
    onClose,
    onPickNormal,
    onPickSecret,
}: {
    visible: boolean;
    onClose: () => void;
    onPickNormal: () => void;
    onPickSecret: () => void;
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
    }, [visible]);

    if (!visible) return null;

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={onClose}>
            <Pressable style={pinStyles.overlay} onPress={onClose}>
                <Animated.View style={[pinStyles.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <Text style={[pinStyles.title, { marginBottom: 4 }]}>{t("folders.newFolderTitle")}</Text>
                        <Text style={[pinStyles.subtitle, { marginBottom: 20 }]}>{t("folders.chooseFolderType")}</Text>

                        <Pressable style={typeStyles.option} onPress={onPickNormal}>
                            <View style={[typeStyles.iconWrap, { backgroundColor: bg("#EEF4FF") }]}>
                                <Ionicons name="folder-outline" size={22} color={fg("#2F80ED")} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={typeStyles.optionTitle}>{t("folders.normalFolder")}</Text>
                                <Text style={typeStyles.optionSub}>{t("folders.normalFolderDesc")}</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />
                        </Pressable>

                        <Pressable style={[typeStyles.option, typeStyles.optionSecret]} onPress={onPickSecret}>
                            <View style={[typeStyles.iconWrap, { backgroundColor: bg("#F5F3FF") }]}>
                                <Ionicons name="lock-closed-outline" size={22} color={fg("#7C3AED")} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={[typeStyles.optionTitle, { color: fg("#7C3AED") }]}>{t("folders.secretFolder")}</Text>
                                <Text style={typeStyles.optionSub}>{t("folders.secretFolderDesc")}</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={fg("#7C3AED")} />
                        </Pressable>

                        <Pressable style={pinStyles.cancelBtn} onPress={onClose}>
                            <Text style={pinStyles.cancelText}>{t("common.cancel")}</Text>
                        </Pressable>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function FoldersScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

    const { customFolders, addFolder, addSecretFolder, removeFolder, secretHiddenIds } = useFolders();
    const { showQuickAd } = useAdManager();
    const { screenshots } = useScreenshots();

    // Type picker
    const [typePickerVisible, setTypePickerVisible] = useState(false);

    // Normal folder modal
    const [modalVisible, setModalVisible] = useState(false);
    const [folderName, setFolderName] = useState("");

    // Secret folder modals
    const [secretNameModalVisible, setSecretNameModalVisible] = useState(false);
    const [secretFolderName, setSecretFolderName] = useState("");
    const [secretPinModalVisible, setSecretPinModalVisible] = useState(false);
    const [secretPinError, setSecretPinError] = useState("");
    const [secretPinStep, setSecretPinStep] = useState<"set" | "confirm">("set");
    const [firstPin, setFirstPin] = useState("");
    const [bioSupported, setBioSupported] = useState(false);
    const [bioChoice, setBioChoice] = useState(false);

    // Seçenek yalnız cihazda parmak izi/Face ID kayıtlıysa gösterilir
    useEffect(() => {
        if (!secretNameModalVisible) return;
        setBioChoice(false);
        (async () => {
            try {
                setBioSupported((await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()));
            } catch {
                setBioSupported(false);
            }
        })();
    }, [secretNameModalVisible]);

    // Delete modal
    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const [selectedFolder, setSelectedFolder] = useState<{ id: string; title: string } | null>(null);

    // Search
    const [q, setQ] = useState("");
    const query = q.trim().toLowerCase();
    const isSearching = query.length > 0;

    const openFolder = (routeName: string) => {
        const slug = encodeURIComponent(routeName);
        router.push(`/folders/${slug}`);
    };

    // Normal folder
    const handleCreateFolder = () => {
        const name = folderName.trim();
        if (!name) return;
        const exists =
            customFolders.some((f) => f.title.toLowerCase() === name.toLowerCase()) ||
            AUTO_KEYS.some((k) => t(`categories.${k}`).toLowerCase() === name.toLowerCase()) ||
            t("categories.all").toLowerCase() === name.toLowerCase();
        if (exists) return;
        addFolder(name);
        setFolderName("");
        setModalVisible(false);
        setTimeout(() => { showQuickAd(); }, 500);
    };

    // Secret folder flow
    const handleSecretNameConfirm = () => {
        const name = secretFolderName.trim();
        if (!name) return;
        setSecretNameModalVisible(false);
        setSecretPinStep("set");
        setFirstPin("");
        setSecretPinError("");
        setSecretPinModalVisible(true);
    };

    const handleSecretPinConfirm = (pin: string) => {
        if (secretPinStep === "set") {
            setFirstPin(pin);
            setSecretPinStep("confirm");
            setSecretPinError("");
            // Reset pin input
            setTimeout(() => { }, 100);
        } else {
            if (pin !== firstPin) {
                setSecretPinError(t("folders.pinMismatch"));
                setSecretPinStep("set");
                setFirstPin("");
            } else {
                addSecretFolder(secretFolderName.trim(), pin, bioSupported && bioChoice);
                setSecretPinModalVisible(false);
                setSecretFolderName("");
                setFirstPin("");
                setSecretPinError("");
                setTimeout(() => { showQuickAd(); }, 500);
            }
        }
    };

    // Delete
    const openDeleteModal = (id: string, title: string) => {
        setSelectedFolder({ id, title });
        setDeleteModalVisible(true);
    };

    const confirmDelete = () => {
        if (selectedFolder) removeFolder(selectedFolder.id);
        setDeleteModalVisible(false);
        setSelectedFolder(null);
    };

    const dataAll = useMemo<Folder[]>(() => {
        const counts = new Map<CategoryKey, number>();
        for (const key of AUTO_KEYS) counts.set(key, 0);
        screenshots.forEach((s) => {
            if (secretHiddenIds.has(s.id)) return; // gizli ss'leri sayma
            counts.set(s.categoryKey, (counts.get(s.categoryKey) ?? 0) + 1);
        });

        const visibleCount = screenshots.filter((s) => !secretHiddenIds.has(s.id)).length;

        const allItem: Folder = {
            id: "all", title: t("categories.all"), count: visibleCount,
            isCustom: false, isSecret: false, routeName: "all", kind: "all", key: "all",
        };

        const autoItems: Folder[] = AUTO_KEYS.map((key) => ({
            id: `auto-${key}`, title: t(`categories.${key}`), count: counts.get(key) ?? 0,
            isCustom: false, isSecret: false, routeName: key, kind: "auto", key: `auto-${key}`,
        }));

        const customItems: Folder[] = customFolders.map((f) => {
            // Gizli klasörün kendi count'u: içindeki her ss sayılır
            if (f.isSecret) {
                return {
                    id: f.id, title: f.title, count: f.screenshotIds.length,
                    isCustom: true, isSecret: true, routeName: f.title, kind: "custom", key: `custom-${f.id}`,
                };
            }
            // Normal custom klasör: gizli ss'leri sayma
            const visibleIds = f.screenshotIds.filter((sid) => !secretHiddenIds.has(sid));
            return {
                id: f.id, title: f.title, count: visibleIds.length,
                isCustom: true, isSecret: false, routeName: f.title, kind: "custom", key: `custom-${f.id}`,
            };
        });

        return [allItem, ...autoItems, ...customItems];
    }, [customFolders, screenshots, secretHiddenIds, t]);

    const data = useMemo(() => {
        if (!isSearching) return dataAll;
        return dataAll.filter((x) => x.kind !== "all").filter((x) => x.title.toLowerCase().includes(query));
    }, [dataAll, isSearching, query]);

    return (
        <EdgeSwipeTabs>
            <View style={[styles.container, { paddingTop: Math.max(12, insets.top + 10) }]}>
                {/* Header */}
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        <View style={styles.headerBadgeRow}>
                            <View style={styles.headerIconWrap}>
                                <Ionicons name="folder" size={12} color={fg("#7C3AED")} />
                            </View>
                            <Text style={styles.headerBadgeText}>SnapZia</Text>
                        </View>
                        <View style={styles.headerTitleRow}>
                            <Text style={styles.headerTitlePurple}>Fold</Text>
                            <Text style={styles.headerTitleBlack}>ers</Text>
                        </View>
                        <Text style={styles.headerSub}>{screenshots.filter(s => !secretHiddenIds.has(s.id)).length} screenshots</Text>
                    </View>
                    <Pressable style={styles.addBtn} onPress={() => setTypePickerVisible(true)}>
                        <Ionicons name="add" size={20} color="#fff" />
                    </Pressable>
                </View>

                {/* Legend */}
                <View style={styles.legendRow}>
                    <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: bg("#2F80ED") }]} />
                        <Text style={styles.legendText}>{t("folders.legendAuto")}</Text>
                    </View>
                    <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: bg("#7C3AED") }]} />
                        <Text style={styles.legendText}>{t("folders.legendCustom")}</Text>
                    </View>
                    <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: bg("#374151") }]} />
                        <Ionicons name="lock-closed" size={10} color={fg("#374151")} />
                        <Text style={styles.legendText}>{t("folders.legendSecret")}</Text>
                    </View>
                </View>

                {/* Search */}
                <View style={styles.searchWrap}>
                    <Ionicons name="search" size={18} color={fg("#6B7280")} />
                    <TextInput
                        value={q}
                        onChangeText={setQ}
                        placeholder={t("common.search")}
                        placeholderTextColor="#9AA0A6"
                        style={styles.searchInput}
                        autoCorrect={false}
                        autoCapitalize="none"
                    />
                    {!!q.length && (
                        <Pressable onPress={() => setQ("")} hitSlop={10}>
                            <Ionicons name="close-circle" size={18} color={fg("#9AA0A6")} />
                        </Pressable>
                    )}
                </View>

                {data.length === 0 ? (
                    <Text style={styles.emptyText}>{t("folders.emptyOrNotFound")}</Text>
                ) : (
                    <FlatList
                        data={data}
                        keyExtractor={(item) => item.key}
                        numColumns={2}
                        columnWrapperStyle={{ gap: 12 }}
                        contentContainerStyle={[styles.grid, { paddingBottom: Math.max(22, insets.bottom + 16) }]}
                        showsVerticalScrollIndicator={false}
                        renderItem={({ item }) => {
                            if (item.kind === "all") {
                                return (
                                    <FolderCard
                                        title={t("categories.all")}
                                        count={item.count}
                                        iconName="albums-outline"
                                        tone="auto"
                                        onPress={() => openFolder("all")}
                                    />
                                );
                            }
                            if (item.kind === "auto") {
                                return (
                                    <FolderCard
                                        title={item.title}
                                        count={item.count}
                                        iconName={getAutoIcon(item.routeName as CategoryKey)}
                                        tone="auto"
                                        onPress={() => openFolder(item.routeName)}
                                    />
                                );
                            }
                            return (
                                <FolderCard
                                    title={item.title}
                                    count={item.count}
                                    iconName={item.isSecret ? "lock-closed-outline" : "folder-outline"}
                                    tone="custom"
                                    isSecret={item.isSecret}
                                    onPress={() => openFolder(item.routeName)}
                                    onLongPress={() => openDeleteModal(item.id, item.title)}
                                />
                            );
                        }}
                    />
                )}

                {/* Folder Type Picker */}
                <FolderTypePicker
                    visible={typePickerVisible}
                    onClose={() => setTypePickerVisible(false)}
                    onPickNormal={() => { setTypePickerVisible(false); setFolderName(""); setModalVisible(true); }}
                    onPickSecret={() => { setTypePickerVisible(false); setSecretFolderName(""); setSecretNameModalVisible(true); }}
                />

                {/* Normal Folder Modal */}
                <Modal visible={modalVisible} transparent animationType="fade" presentationStyle="overFullScreen" statusBarTranslucent onRequestClose={() => setModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalCard}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>{t("folders.newFolderTitle")}</Text>
                                <Pressable onPress={() => setModalVisible(false)} hitSlop={10}>
                                    <Ionicons name="close" size={20} color={fg("#111")} />
                                </Pressable>
                            </View>
                            <TextInput
                                style={styles.modalInput}
                                placeholder={t("folders.folderNameExample")}
                                placeholderTextColor="#BABFC6"
                                value={folderName}
                                onChangeText={setFolderName}
                                autoFocus
                            />
                            <View style={styles.modalActions}>
                                <Pressable style={[styles.modalBtn, styles.cancel]} onPress={() => setModalVisible(false)}>
                                    <Text style={styles.modalBtnText}>{t("common.cancel")}</Text>
                                </Pressable>
                                <Pressable style={[styles.modalBtn, styles.save]} onPress={handleCreateFolder}>
                                    <Text style={[styles.modalBtnText, { color: "#fff" }]}>{t("common.save")}</Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* Secret Folder Name Modal */}
                <Modal visible={secretNameModalVisible} transparent animationType="fade" presentationStyle="overFullScreen" statusBarTranslucent onRequestClose={() => setSecretNameModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalCard}>
                            <View style={styles.modalHeader}>
                                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                    <Ionicons name="lock-closed-outline" size={18} color={fg("#7C3AED")} />
                                    <Text style={[styles.modalTitle, { color: fg("#7C3AED") }]}>{t("folders.secretFolder")}</Text>
                                </View>
                                <Pressable onPress={() => setSecretNameModalVisible(false)} hitSlop={10}>
                                    <Ionicons name="close" size={20} color={fg("#111")} />
                                </Pressable>
                            </View>
                            <TextInput
                                style={styles.modalInput}
                                placeholder={t("folders.secretFolderNameExample")}
                                placeholderTextColor="#BABFC6"
                                value={secretFolderName}
                                onChangeText={setSecretFolderName}
                                autoFocus
                            />
                            {bioSupported && (
                                <View style={styles.bioRow}>
                                    <Ionicons name="finger-print" size={20} color={fg("#7C3AED")} />
                                    <Text style={styles.bioText}>{t("folders.useBiometric")}</Text>
                                    <Switch value={bioChoice} onValueChange={setBioChoice} trackColor={{ true: "#7C3AED" }} />
                                </View>
                            )}
                            <View style={styles.modalActions}>
                                <Pressable style={[styles.modalBtn, styles.cancel]} onPress={() => setSecretNameModalVisible(false)}>
                                    <Text style={styles.modalBtnText}>{t("common.cancel")}</Text>
                                </Pressable>
                                <Pressable style={[styles.modalBtn, { backgroundColor: bg("#7C3AED") }]} onPress={handleSecretNameConfirm}>
                                    <Text style={[styles.modalBtnText, { color: "#fff" }]}>{t("common.next") ?? "Next"}</Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* PIN Set/Confirm Modal */}
                <PinModal
                    visible={secretPinModalVisible}
                    title={secretPinStep === "set" ? t("folders.setPinTitle") : t("folders.confirmPinTitle")}
                    subtitle={secretPinStep === "set" ? t("folders.setPinSubtitle") : t("folders.confirmPinSubtitle")}
                    error={secretPinError}
                    step={secretPinStep}
                    onClose={() => { setSecretPinModalVisible(false); setSecretPinError(""); setFirstPin(""); }}
                    onConfirm={handleSecretPinConfirm}
                />

                {/* Delete Modal */}
                <Modal visible={deleteModalVisible} transparent animationType="fade" presentationStyle="overFullScreen" statusBarTranslucent onRequestClose={() => setDeleteModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.deleteCard}>
                            <Ionicons name="trash-outline" size={28} color={fg("#E74C3C")} />
                            <Text style={styles.deleteTitle}>{t("folders.deleteFolderTitle")}</Text>
                            <Text style={styles.deleteDesc}>{t("folders.deleteFolderConfirm", { title: selectedFolder?.title ?? "" })}</Text>
                            <View style={styles.deleteActions}>
                                <Pressable style={[styles.modalBtn, styles.cancel]} onPress={() => setDeleteModalVisible(false)}>
                                    <Text style={styles.modalBtnText}>{t("common.cancel")}</Text>
                                </Pressable>
                                <Pressable style={[styles.modalBtn, styles.danger]} onPress={confirmDelete}>
                                    <Text style={[styles.modalBtnText, { color: "#fff" }]}>{t("common.delete")}</Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </Modal>
            </View>
        </EdgeSwipeTabs>
    );
}

const pinStyles = themed({
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
    card: { width: "100%", backgroundColor: "#fff", borderRadius: 22, padding: 24, alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 24, elevation: 12 },
    lockWrap: { width: 58, height: 58, borderRadius: 18, backgroundColor: "#F5F3FF", alignItems: "center", justifyContent: "center", marginBottom: 16, alignSelf: "center" },
    title: { fontSize: 17, fontWeight: "800", color: "#111", textAlign: "center", marginBottom: 4 },
    subtitle: { fontSize: 13, color: "#6B7280", textAlign: "center", marginBottom: 20, fontWeight: "500" },
    dotsRow: { flexDirection: "row", gap: 16, marginBottom: 8, justifyContent: "center" },
    dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: "#7C3AED", backgroundColor: "transparent" },
    dotFilled: { backgroundColor: "#7C3AED" },
    errorText: { color: "#E53935", fontSize: 12, fontWeight: "600", marginBottom: 8, textAlign: "center" },
    numpad: { flexDirection: "row", flexWrap: "wrap", width: 240, gap: 12, justifyContent: "center", marginTop: 16, marginBottom: 16 },
    numKey: { width: 64, height: 52, borderRadius: 14, backgroundColor: "#F7F8FA", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E5E7EB" },
    numKeyEmpty: { backgroundColor: "transparent", borderColor: "transparent" },
    numKeyPressed: { backgroundColor: "#E5E7EB" },
    numKeyText: { fontSize: 20, fontWeight: "700", color: "#111" },
    cancelBtn: { marginTop: 8, height: 48, width: "100%", borderRadius: 12, backgroundColor: "#F0F0F5", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E0E0E8", paddingHorizontal: 20 },
    cancelText: { fontSize: 14, fontWeight: "700", color: "#374151" },
});

const typeStyles = themed({
    option: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#F7F8FA", borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#E5E7EB" },
    optionSecret: { backgroundColor: "#F5F3FF", borderColor: "#DDD6FE" },
    iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
    optionTitle: { fontSize: 14, fontWeight: "800", color: "#111", marginBottom: 2 },
    optionSub: { fontSize: 12, color: "#6B7280", fontWeight: "500" },
});

const styles = themed({
    container: { flex: 1, backgroundColor: "#fff", paddingHorizontal: 16 },
    headerRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 },
    headerLeft: { gap: 3 },
    headerBadgeRow: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 1 },
    headerIconWrap: { width: 20, height: 20, borderRadius: 6, backgroundColor: "#F5F3FF", alignItems: "center", justifyContent: "center" },
    headerBadgeText: { fontSize: 11, fontWeight: "700", color: "#9AA0A6", letterSpacing: 0.5, textTransform: "uppercase" },
    headerTitleRow: { flexDirection: "row", alignItems: "baseline" },
    headerTitlePurple: { fontSize: 26, fontWeight: "900", color: "#7C3AED", letterSpacing: -0.5 },
    headerTitleBlack: { fontSize: 26, fontWeight: "900", color: "#111", letterSpacing: -0.5 },
    headerSub: { color: "#9AA0A6", fontWeight: "600", fontSize: 12 },
    addBtn: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#111", alignItems: "center", justifyContent: "center" },
    legendRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 4, flex: 1 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendText: { color: "#6B7280", fontWeight: "700", fontSize: 11 },
    searchWrap: { height: 44, borderRadius: 14, backgroundColor: "#F7F8FA", paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12, borderWidth: 1, borderColor: "#EEF0F3" },
    searchInput: { flex: 1, color: "#111", fontSize: 14 },
    grid: { paddingBottom: 22, gap: 12 },
    emptyText: { textAlign: "center", color: "#888", marginTop: 16, fontWeight: "700" },
    modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center", padding: 20 },
    modalCard: { width: "100%", backgroundColor: "#fff", borderRadius: 16, padding: 16 },
    modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
    modalTitle: { color: "#111", fontSize: 16, fontWeight: "800" },
    modalInput: { color: "#111", height: 46, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, paddingHorizontal: 12, marginBottom: 12, backgroundColor: "#fff" },
    bioRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
    bioText: { flex: 1, color: "#111", fontWeight: "600" },
    modalActions: { flexDirection: "row", gap: 10 },
    modalBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
    cancel: { backgroundColor: "#EDEFF2" },
    save: { backgroundColor: "#2F80ED" },
    danger: { backgroundColor: "#E74C3C" },
    modalBtnText: { color: "#111", fontWeight: "700" },
    deleteCard: { width: "100%", backgroundColor: "#fff", borderRadius: 16, padding: 18, alignItems: "center" },
    deleteTitle: { color: "#111", fontSize: 16, fontWeight: "800", marginTop: 6 },
    deleteDesc: { textAlign: "center", color: "#555", marginTop: 8, marginBottom: 14 },
    deleteActions: { flexDirection: "row", gap: 10, width: "100%" },
});