import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTranslation } from "../../i18n/useTranslation";

type Props = {
    canUndo: boolean;
    canApply: boolean;
    applying: boolean;
    onUndo: () => void;
    onReset: () => void;
    onApply: () => void;
};

export default function CropBar({ canUndo, canApply, applying, onUndo, onReset, onApply }: Props) {
    const { t } = useTranslation();

    return (
        <View style={styles.wrap}>
            <Pressable style={[styles.btn, !canUndo && styles.disabled]} disabled={!canUndo} onPress={onUndo}>
                <Ionicons name="arrow-undo-outline" size={18} color="#fff" />
                <Text style={styles.text} numberOfLines={1}>{t("editor.undo")}</Text>
            </Pressable>

            <Pressable style={styles.btn} onPress={onReset}>
                <Ionicons name="refresh-outline" size={18} color="#fff" />
                <Text style={styles.text} numberOfLines={1}>{t("editor.reset")}</Text>
            </Pressable>

            <Pressable
                style={[styles.btn, styles.apply, !canApply && styles.disabled]}
                disabled={!canApply}
                onPress={onApply}
            >
                {applying ? (
                    <ActivityIndicator color="#fff" size="small" />
                ) : (
                    <Ionicons name="checkmark" size={18} color="#fff" />
                )}
                <Text style={styles.text} numberOfLines={1}>{t("editor.applyCrop")}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        flexDirection: "row",
        gap: 8,
        paddingHorizontal: 16,
        paddingTop: 10,
        backgroundColor: "#0F1115",
    },
    btn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: "rgba(255,255,255,0.1)",
    },
    apply: { flex: 1.6, backgroundColor: "#22A06B" },
    disabled: { opacity: 0.35 },
    text: { color: "#fff", fontWeight: "800", fontSize: 12 },
});