import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTranslation } from "../../i18n/useTranslation";
import type { EditorMode } from "./editorTypes";

const MODES: { key: EditorMode; icon: keyof typeof Ionicons.glyphMap; labelKey: string }[] = [
    { key: "crop", icon: "crop-outline", labelKey: "editor.crop" },
    { key: "draw", icon: "brush-outline", labelKey: "editor.draw" },
];

type Props = {
    mode: EditorMode;
    onChangeMode: (mode: EditorMode) => void;
    bottomInset: number;
};

export default function EditorToolbar({ mode, onChangeMode, bottomInset }: Props) {
    const { t } = useTranslation();

    return (
        <View style={[styles.wrap, { paddingBottom: Math.max(12, bottomInset + 8) }]}>
            {MODES.map((m) => {
                const active = m.key === mode;
                return (
                    <Pressable
                        key={m.key}
                        style={[styles.tab, active && styles.tabActive]}
                        onPress={() => onChangeMode(m.key)}
                    >
                        <Ionicons name={m.icon} size={18} color="#fff" />
                        <Text style={styles.tabText}>{t(m.labelKey)}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        flexDirection: "row",
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 12,
        backgroundColor: "#0F1115",
        borderTopWidth: 1,
        borderTopColor: "rgba(255,255,255,0.08)",
    },
    tab: {
        flex: 1,
        height: 48,
        borderRadius: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: "rgba(255,255,255,0.08)",
    },
    tabActive: { backgroundColor: "#2F80ED" },
    tabText: { color: "#fff", fontWeight: "900", fontSize: 13 },
});