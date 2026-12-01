import React from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

type ItemActionsSheetProps = {
    visible: boolean;
    title?: string;
    favoriteActive: boolean;
    onClose: () => void;

    onToggleFavorite: () => void;
    onChangeCategory: () => void; // artık "Düzenle" gibi kullanıyoruz
    onAddNote: () => void;
    onShare: () => void;
    onDelete: () => void;
};

export default function ItemActionsSheet({
    visible,
    title,
    favoriteActive,
    onClose,
    onToggleFavorite,
    onChangeCategory,
    onAddNote,
    onShare,
    onDelete,
}: ItemActionsSheetProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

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
                <Pressable style={[styles.sheet, { paddingBottom: Math.max(18, insets.bottom + 12) }]} onPress={() => { }}>
                    {!!title?.length && (
                        <Text style={styles.headerTitle} numberOfLines={2}>
                            {title}
                        </Text>
                    )}

                    <Pressable style={styles.row} onPress={onToggleFavorite}>
                        <View style={styles.rowLeft}>
                            <Ionicons
                                name={favoriteActive ? "heart" : "heart-outline"}
                                size={20}
                                color={favoriteActive ? fg("#E74C3C") : fg("#111")}
                            />
                            <Text style={styles.rowText}>
                                {favoriteActive ? t("actions.removeFromFavorites") : t("actions.addToFavorites")}
                            </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />
                    </Pressable>

                    {/* Düzenle (Kategori + Klasörler) */}
                    <Pressable style={styles.row} onPress={onChangeCategory}>
                        <View style={styles.rowLeft}>
                            <Ionicons name="options-outline" size={20} color={fg("#111")} />
                            <Text style={styles.rowText}>{t("actions.organize")}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />
                    </Pressable>

                    <Pressable style={styles.row} onPress={onAddNote}>
                        <View style={styles.rowLeft}>
                            <Ionicons name="document-text-outline" size={20} color={fg("#111")} />
                            <Text style={styles.rowText}>{t("actions.addNote")}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />
                    </Pressable>

                    <Pressable style={styles.row} onPress={onShare}>
                        <View style={styles.rowLeft}>
                            <Ionicons name="share-social-outline" size={20} color={fg("#111")} />
                            <Text style={styles.rowText}>{t("actions.share")}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable style={[styles.row, styles.dangerRow]} onPress={onDelete}>
                        <View style={styles.rowLeft}>
                            <Ionicons name="trash-outline" size={20} color={fg("#B42318")} />
                            <Text style={[styles.rowText, styles.dangerText]}>{t("actions.delete")}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={fg("#B42318")} />
                    </Pressable>

                    <Pressable style={styles.cancelBtn} onPress={onClose}>
                        <Text style={styles.cancelText}>{t("actions.close")}</Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = themed({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.35)",
        justifyContent: "flex-end",
    },
    sheet: {
        backgroundColor: "#fff",
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        padding: 14,
    },
    headerTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: "#111",
        marginBottom: 10,
    },
    row: {
        height: 52,
        borderRadius: 12,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#F7F8FA",
        marginBottom: 10,
    },
    rowLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, paddingRight: 12 },
    rowText: { fontSize: 14, fontWeight: "700", color: "#111", flex: 1 },
    divider: { height: 8 },
    dangerRow: { backgroundColor: "#FFF1F1" },
    dangerText: { color: "#B42318" },
    cancelBtn: {
        height: 46,
        borderRadius: 12,
        backgroundColor: "#111",
        alignItems: "center",
        justifyContent: "center",
        marginTop: 6,
    },
    cancelText: { color: "#fff", fontWeight: "800" },
});