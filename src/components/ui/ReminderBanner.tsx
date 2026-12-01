import React, { useEffect, useRef, useState } from "react";
import { Animated, AppState, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReminderStore } from "../../store/reminderStore";
import { useFolders } from "../../store/folders";
import { useTranslation } from "../../i18n/useTranslation";
import type { ReminderItem } from "../../store/reminderStore";
import { fg, themed } from "../../theme/theme";

export default function ReminderBanner() {
    const { t } = useTranslation();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { reminders, markCompleted } = useReminderStore();
    const { secretHiddenIds } = useFolders();

    const [current, setCurrent] = useState<ReminderItem | null>(null);
    const hidden = !!current && secretHiddenIds.has(current.screenshotId);
    const translateY = useRef(new Animated.Value(-120)).current;
    const visible = useRef(false);

    // Vadesi gelmiş reminder'ları kontrol et
    const checkDue = () => {
        const now = Date.now();
        const due = reminders.find((r) => !r.completedAt && r.dueDate <= now);
        if (due && !visible.current) {
            setCurrent(due);
            visible.current = true;
            Animated.spring(translateY, {
                toValue: 0,
                useNativeDriver: true,
                damping: 18,
                stiffness: 200,
            }).start();
        }
    };

    useEffect(() => {
        // reminders değiştiğinde kontrol et
        checkDue();
    }, [reminders]);

    useEffect(() => {
        // Uygulama arka plandan geri döndüğünde kontrol et
        const sub = AppState.addEventListener("change", (state) => {
            if (state === "active") checkDue();
        });
        return () => sub.remove();
    }, [reminders]);

    const dismiss = (goTo?: string) => {
        Animated.timing(translateY, {
            toValue: -120,
            duration: 280,
            useNativeDriver: true,
        }).start(() => {
            if (current) markCompleted(current.id);
            setCurrent(null);
            visible.current = false;
            if (goTo) router.push(goTo as any);
        });
    };

    if (!current) return null;

    return (
        <Animated.View
            style={[
                styles.banner,
                { top: Math.max(12, insets.top + 8), transform: [{ translateY }] },
            ]}
        >
            <Pressable
                style={styles.inner}
                onPress={() => dismiss(hidden ? undefined : `/screenshot/${current.screenshotId}`)}
            >
                <View style={styles.iconWrap}>
                    <Ionicons name="alarm" size={20} color={fg("#7C3AED")} />
                </View>
                <View style={styles.textWrap}>
                    <Text style={styles.label}>{t("reminders.bannerLabel")}</Text>
                    <Text style={styles.title} numberOfLines={1}>
                        {hidden ? t("folders.secretFolder") : current.title}
                    </Text>
                </View>
                <Pressable onPress={() => dismiss()} hitSlop={10} style={styles.closeBtn}>
                    <Ionicons name="close" size={18} color={fg("#6B7280")} />
                </Pressable>
            </Pressable>
        </Animated.View>
    );
}

const styles = themed({
    banner: {
        position: "absolute",
        left: 16,
        right: 16,
        zIndex: 9999,
    },
    inner: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#fff",
        borderRadius: 16,
        padding: 12,
        gap: 10,
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 4 },
        elevation: 8,
        borderWidth: 1,
        borderColor: "#E4D9FF",
    },
    iconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: "#F5F0FF",
        alignItems: "center",
        justifyContent: "center",
    },
    textWrap: { flex: 1 },
    label: { fontSize: 11, fontWeight: "700", color: "#7C3AED", marginBottom: 2 },
    title: { fontSize: 14, fontWeight: "800", color: "#111" },
    closeBtn: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
    },
});