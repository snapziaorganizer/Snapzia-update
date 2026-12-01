import React from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

export type CategoryKey = "shopping" | "messages" | "ideas" | "documents" | "media" | "other";

type Props = {
    visible: boolean;
    value: CategoryKey;
    onClose: () => void;
    onSelect: (key: CategoryKey) => void;
};

const ORDER: CategoryKey[] = ["shopping", "messages", "ideas", "documents", "media", "other"];

export default function CategoryPickerSheet({ visible, value, onClose, onSelect }: Props) {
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
                    <Text style={styles.title}>{t("actions.selectCategory")}</Text>

                    {ORDER.map((key) => {
                        const selected = key === value;
                        return (
                            <Pressable
                                key={key}
                                style={[styles.row, selected && styles.rowSelected]}
                                onPress={() => {
                                    onSelect(key);
                                    onClose();
                                }}
                            >
                                <Text style={styles.rowText}>{t(`categories.${key}` as any)}</Text>
                                {selected && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>
                        );
                    })}

                    <Pressable style={styles.cancelBtn} onPress={onClose}>
                        <Text style={styles.cancelText}>{t("common.cancel")}</Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = themed({
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" },
    sheet: { backgroundColor: "#fff", borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 14 },
    title: { fontSize: 16, fontWeight: "800", color: "#111", marginBottom: 10 },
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
    rowSelected: { backgroundColor: "#EEF4FF" },
    rowText: { fontSize: 14, fontWeight: "700", color: "#111" },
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