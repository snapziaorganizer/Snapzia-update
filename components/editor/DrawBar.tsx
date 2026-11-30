import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { DrawTool } from "./DrawLayer";

export const DRAW_COLORS = ["#FF3B30", "#FFCC00", "#34C759", "#2F80ED", "#FFFFFF", "#111111"];
export const DRAW_WIDTHS = [0.004, 0.008, 0.015]; // görsel genişliğinin oranı
const DOT_SIZES = [6, 10, 16];

type IconName = keyof typeof Ionicons.glyphMap;

const TOOLS: { key: DrawTool; icon: IconName; rotate?: string }[] = [
    { key: "pen", icon: "pencil-outline" },
    { key: "line", icon: "remove-outline", rotate: "-45deg" },
    { key: "arrow", icon: "arrow-forward-outline", rotate: "-45deg" },
    { key: "rect", icon: "square-outline" },
    { key: "ellipse", icon: "ellipse-outline" },
    { key: "blur", icon: "water-outline" },
    { key: "eraser", icon: "backspace-outline" },
];

type Props = {
    tool: DrawTool;
    color: string;
    widthIdx: number;
    canUndo: boolean;
    canRedo: boolean;
    canClear: boolean;
    onColor: (c: string) => void;
    onWidth: (i: number) => void;
    onTool: (t: DrawTool) => void;
    onUndo: () => void;
    onRedo: () => void;
    onClear: () => void;
};

export default function DrawBar({
    tool,
    color,
    widthIdx,
    canUndo,
    canRedo,
    canClear,
    onColor,
    onWidth,
    onTool,
    onUndo,
    onRedo,
    onClear,
}: Props) {
    const eraser = tool === "eraser";
    const hasColor = tool !== "eraser" && tool !== "blur"; // blur renk kullanmaz

    return (
        <View style={styles.wrap}>
            <View style={styles.row}>
                {DRAW_COLORS.map((c) => {
                    const selected = hasColor && c === color;
                    return (
                        <Pressable key={c} onPress={() => onColor(c)} hitSlop={6} style={[styles.ring, selected && styles.ringActive]}>
                            <View style={[styles.swatch, { backgroundColor: c }]} />
                        </Pressable>
                    );
                })}
            </View>

            <View style={styles.toolRow}>
                {TOOLS.map((item) => (
                    <Pressable
                        key={item.key}
                        onPress={() => onTool(item.key)}
                        style={[styles.toolBtn, tool === item.key && styles.btnActive]}
                    >
                        <Ionicons
                            name={item.icon}
                            size={20}
                            color="#fff"
                            style={item.rotate ? { transform: [{ rotate: item.rotate }] } : undefined}
                        />
                    </Pressable>
                ))}
            </View>

            <View style={styles.row}>
                {DOT_SIZES.map((d, i) => {
                    const selected = !eraser && i === widthIdx;
                    return (
                        <Pressable key={i} onPress={() => onWidth(i)} style={[styles.iconBtn, selected && styles.btnActive]}>
                            <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: "#fff" }} />
                        </Pressable>
                    );
                })}

                <View style={{ flex: 1 }} />

                <Pressable style={[styles.iconBtn, !canUndo && styles.disabled]} disabled={!canUndo} onPress={onUndo}>
                    <Ionicons name="arrow-undo-outline" size={18} color="#fff" />
                </Pressable>
                <Pressable style={[styles.iconBtn, !canRedo && styles.disabled]} disabled={!canRedo} onPress={onRedo}>
                    <Ionicons name="arrow-redo-outline" size={18} color="#fff" />
                </Pressable>
                <Pressable style={[styles.iconBtn, !canClear && styles.disabled]} disabled={!canClear} onPress={onClear}>
                    <Ionicons name="trash-outline" size={18} color="#fff" />
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 10,
        backgroundColor: "#0F1115",
    },
    row: { flexDirection: "row", alignItems: "center", gap: 8 },
    toolRow: { flexDirection: "row", alignItems: "center", gap: 6 },

    ring: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: "transparent",
    },
    ringActive: { borderColor: "#fff" },
    swatch: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.35)",
    },

    iconBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.1)",
    },
    toolBtn: {
        flex: 1,
        maxWidth: 44,
        height: 40,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.1)",
    },
    btnActive: { backgroundColor: "#2F80ED" },
    disabled: { opacity: 0.35 },
});