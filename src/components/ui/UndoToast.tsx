import React, { useEffect } from "react";
import { View, Text, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { themed } from "../../theme/theme";
import { useTranslation } from "../../i18n/useTranslation";

type UndoToastProps = {
    visible: boolean;
    message: string;
    durationMs?: number;
    actionLabel?: string;
    onAction: () => void;
    onDismiss: () => void;
};

export default function UndoToast({
    visible,
    message,
    durationMs = 4500,
    actionLabel,
    onAction,
    onDismiss,
}: UndoToastProps) {
    const insets = useSafeAreaInsets();
    const { t: translate } = useTranslation();
    useEffect(() => {
        if (!visible) return;
        const t = setTimeout(() => onDismiss(), durationMs);
        return () => clearTimeout(t);
    }, [visible, durationMs, onDismiss]);

    if (!visible) return null;

    return (
        <View pointerEvents="box-none" style={[styles.root, { bottom: Math.max(18, insets.bottom + 70) }]}>
            <View style={styles.toast}>
                <Text style={styles.msg} numberOfLines={2}>
                    {message}
                </Text>

                <Pressable
                    onPress={() => {
                        onAction();
                        onDismiss();
                    }}
                    style={styles.btn}
                >
                    <Text style={styles.btnText}>{actionLabel ?? translate("common.undo")}</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = themed({
    root: {
        position: "absolute",
        left: 0,
        right: 0,
        alignItems: "center",
        paddingHorizontal: 14,
    },
    toast: {
        width: "100%",
        maxWidth: 560,
        backgroundColor: "#111",
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    msg: { color: "#fff", flex: 1, fontSize: 13, fontWeight: "600" },
    btn: {
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: "rgba(255,255,255,0.12)",
    },
    btnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
});