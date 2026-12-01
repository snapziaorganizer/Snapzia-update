import React, { useMemo, useState } from "react";
import {
    Modal,
    View,
    Text,
    Pressable,
    TextInput,
    ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

export type CategoryKey = "shopping" | "messages" | "ideas" | "documents" | "media" | "other";

export type FolderRow = {
    id: string;
    title: string;
    isSecret?: boolean;
};

type Props = {
    visible: boolean;
    onClose: () => void;
    categoryValue: CategoryKey;
    onSelectCategory: (key: CategoryKey) => void;
    folders: FolderRow[];
    isInFolder: (folderId: string) => boolean;
    // Sheet sadece intent'i bildiriyor; PIN kontrolü parent'ta yapılıyor
    onToggleFolder: (folderId: string) => void;
};

const CATEGORY_ORDER: CategoryKey[] = ["shopping", "messages", "ideas", "documents", "media", "other"];

export default function ItemOrganizeSheet({
    visible,
    onClose,
    categoryValue,
    onSelectCategory,
    folders,
    isInFolder,
    onToggleFolder,
}: Props) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const [q, setQ] = useState("");

    const query = q.trim().toLowerCase();
    const isSearching = query.length > 0;

    const filteredCategories = useMemo(() => {
        if (!query) return CATEGORY_ORDER;
        return CATEGORY_ORDER.filter((key) => {
            const label = t(`categories.${key}` as any).toLowerCase();
            return label.includes(query) || key.includes(query);
        });
    }, [query, t]);

    const filteredFolders = useMemo(() => {
        if (!query) return folders;
        return folders.filter((f) => f.title.toLowerCase().includes(query));
    }, [folders, query]);

    const canRemoveCategory = categoryValue !== "other";
    const showCategoryHeader = !isSearching || filteredCategories.length > 0;
    const showFoldersHeader = !isSearching || filteredFolders.length > 0;
    const showRemoveRow = !isSearching;

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            presentationStyle="overFullScreen"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <Pressable style={styles.overlay} onPress={onClose}>
                <Pressable
                    style={[styles.sheet, { paddingBottom: Math.max(18, insets.bottom + 12) }]}
                    onPress={() => {}}
                >
                    <View style={styles.headerRow}>
                        <Text style={styles.title}>{t("actions.organize")}</Text>
                        <Pressable onPress={onClose} hitSlop={10}>
                            <Ionicons name="close" size={22} color={fg("#111")} />
                        </Pressable>
                    </View>

                    <View style={styles.searchWrap}>
                        <Ionicons name="search" size={18} color={fg("#6B7280")} />
                        <TextInput
                            value={q}
                            onChangeText={setQ}
                            placeholder={t("common.search")}
                            placeholderTextColor="#9AA0A6"
                            style={styles.searchInput}
                        />
                        {!!q.length && (
                            <Pressable onPress={() => setQ("")} hitSlop={10}>
                                <Ionicons name="close-circle" size={18} color={fg("#9AA0A6")} />
                            </Pressable>
                        )}
                    </View>

                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ paddingBottom: 6 }}
                    >
                        {showCategoryHeader && (
                            <Text style={styles.sectionTitle}>{t("screenshotDetail.category")}</Text>
                        )}

                        {showRemoveRow && (
                            <Pressable
                                disabled={!canRemoveCategory}
                                style={[
                                    styles.row,
                                    styles.removeRow,
                                    !canRemoveCategory && styles.disabledRow,
                                ]}
                                onPress={() => onSelectCategory("other")}
                            >
                                <View style={styles.rowLeft}>
                                    <Ionicons
                                        name="remove-circle-outline"
                                        size={20}
                                        color={canRemoveCategory ? fg("#B42318") : fg("#9AA0A6")}
                                    />
                                    <View style={{ flex: 1 }}>
                                        <Text style={[styles.rowText, styles.removeText]}>
                                            {t("actions.removeCategory")}
                                        </Text>
                                        <Text
                                            style={[
                                                styles.hintText,
                                                !canRemoveCategory && styles.hintTextDisabled,
                                            ]}
                                        >
                                            {t("organize.removeCategoryHint")}
                                        </Text>
                                    </View>
                                </View>
                                <Ionicons
                                    name="chevron-forward"
                                    size={18}
                                    color={canRemoveCategory ? fg("#B42318") : fg("#9AA0A6")}
                                />
                            </Pressable>
                        )}

                        {filteredCategories.map((key) => {
                            const selected = key === categoryValue;
                            return (
                                <Pressable
                                    key={key}
                                    style={[styles.row, selected && styles.rowSelected]}
                                    onPress={() => onSelectCategory(key)}
                                >
                                    <View style={styles.rowLeft}>
                                        <Ionicons
                                            name={selected ? "radio-button-on" : "radio-button-off"}
                                            size={20}
                                            color={selected ? fg("#2F80ED") : fg("#9AA0A6")}
                                        />
                                        <Text style={styles.rowText}>
                                            {t(`categories.${key}` as any)}
                                        </Text>
                                    </View>
                                </Pressable>
                            );
                        })}

                        {showCategoryHeader && showFoldersHeader && (
                            <View style={styles.divider} />
                        )}

                        {showFoldersHeader && (
                            <Text style={styles.sectionTitle}>{t("folders.title")}</Text>
                        )}

                        {filteredFolders.length === 0 ? (
                            !isSearching ? (
                                <Text style={styles.emptyText}>
                                    {t("folders.emptyOrNotFound")}
                                </Text>
                            ) : null
                        ) : (
                            <View style={{ gap: 10 }}>
                                {filteredFolders.map((f) => {
                                    const checked = isInFolder(f.id);
                                    return (
                                        <Pressable
                                            key={f.id}
                                            onPress={() => onToggleFolder(f.id)}
                                            style={[
                                                styles.folderRow,
                                                checked
                                                    ? styles.folderRowChecked
                                                    : styles.folderRowUnchecked,
                                                f.isSecret && styles.folderRowSecret,
                                            ]}
                                        >
                                            <View style={styles.folderRowLeft}>
                                                {f.isSecret && (
                                                    <Ionicons
                                                        name="lock-closed"
                                                        size={14}
                                                        color={checked ? fg("#2F80ED") : fg("#88909A")}
                                                        style={{ marginRight: 6 }}
                                                    />
                                                )}
                                                <Text
                                                    style={[
                                                        styles.folderRowText,
                                                        f.isSecret && styles.folderRowTextSecret,
                                                    ]}
                                                    numberOfLines={1}
                                                >
                                                    {f.title}
                                                </Text>
                                            </View>
                                            <Ionicons
                                                name={checked ? "checkmark-circle" : "ellipse-outline"}
                                                size={22}
                                                color={checked ? fg("#2F80ED") : fg("#9AA0A6")}
                                            />
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}

                        {isSearching &&
                            filteredCategories.length === 0 &&
                            filteredFolders.length === 0 && (
                                <Text style={styles.emptyText}>
                                    {t("folders.emptyOrNotFound")}
                                </Text>
                            )}

                        <Pressable style={styles.doneBtn} onPress={onClose}>
                            <Text style={styles.doneText}>{t("common.close")}</Text>
                        </Pressable>
                    </ScrollView>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = themed({
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" },
    sheet: {
        backgroundColor: "#fff",
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        padding: 14,
        maxHeight: "86%",
    },
    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 10,
    },
    title: { fontSize: 16, fontWeight: "800", color: "#111" },
    searchWrap: {
        height: 42,
        borderRadius: 12,
        backgroundColor: "#F7F8FA",
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 12,
    },
    searchInput: { flex: 1, color: "#111", fontSize: 14 },
    sectionTitle: { fontSize: 13, fontWeight: "800", color: "#6B7280", marginBottom: 8 },
    row: {
        minHeight: 52,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#F7F8FA",
        marginBottom: 10,
    },
    rowSelected: { backgroundColor: "#EEF4FF" },
    rowLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, paddingRight: 12 },
    rowText: { fontSize: 14, fontWeight: "700", color: "#111" },
    removeRow: { backgroundColor: "#FFF1F1", borderWidth: 1, borderColor: "#FEE4E2" },
    removeText: { color: "#B42318" },
    hintText: { marginTop: 2, fontSize: 12, color: "#7A271A", fontWeight: "600" },
    hintTextDisabled: { color: "#9AA0A6" },
    divider: { height: 14 },
    disabledRow: { opacity: 0.6 },
    folderRow: {
        height: 44,
        borderRadius: 10,
        borderWidth: 1,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },
    folderRowLeft: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    folderRowChecked: { borderColor: "#2F80ED", backgroundColor: "#EEF4FF" },
    folderRowUnchecked: { borderColor: "#E5E7EB", backgroundColor: "#fff" },
    folderRowSecret: { borderStyle: "dashed" },
    folderRowText: { fontWeight: "700", color: "#111", flex: 1 },
    folderRowTextSecret: { color: "#374151" },
    emptyText: { color: "#666", marginBottom: 10 },
    doneBtn: {
        height: 46,
        borderRadius: 12,
        backgroundColor: "#111",
        alignItems: "center",
        justifyContent: "center",
        marginTop: 14,
    },
    doneText: { color: "#fff", fontWeight: "800" },
});