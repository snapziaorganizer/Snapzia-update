import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "../../i18n/useTranslation";

type Tone = "auto" | "custom";

type Props = {
    title: string;
    count: number;
    iconName?: keyof typeof Ionicons.glyphMap;
    tone: Tone;
    onPress?: () => void;
    onLongPress?: () => void;
    isSecret?: boolean;
};

function getStyles(tone: Tone, isSecret?: boolean) {
    if (isSecret) {
        // Gizli klasör rengi ve ikonları
        return {
            bg: "#F2F2F6",         // Açık gri arka plan
            border: "#BABFC6",     // Gri çerçeve
            icon: "#374151",       // Koyu ikon
            title: "#374151",      // Koyu başlık
            count: "#88909A"       // Gri count
        };
    }
    if (tone === "custom") {
        return { bg: "#F5F3FF", border: "#E9D5FF", icon: "#7C3AED", title: "#111", count: "#6B7280" };
    }
    return { bg: "#EEF4FF", border: "#D6E4FF", icon: "#2F80ED", title: "#111", count: "#6B7280" };
}

export default function FolderCard({
    title,
    count,
    iconName = "folder-outline",
    tone,
    onPress,
    onLongPress,
    isSecret
}: Props) {
    const { t, language } = useTranslation();
    const c = getStyles(tone, isSecret);
    const itemLabel = language === "tr" ? "öğe" : count === 1 ? "item" : "items";
    const appliedIcon = isSecret ? "lock-closed-outline" : iconName;

    return (
        <Pressable
            style={[
                styles.card,
                { backgroundColor: c.bg, borderColor: c.border },
                isSecret && { opacity: 1 }, // Gizli klasörü daha kolay görmek istersen opaklığı azaltabilirsin (0.85-0.95 arası)
            ]}
            onPress={onPress}
            onLongPress={onLongPress}
            delayLongPress={420}
        >
            <View style={styles.topRow}>
                <View style={styles.iconWrap}>
                    <Ionicons name={appliedIcon} size={18} color={c.icon} />
                </View>
            </View>

            <Text style={[styles.title, { color: c.title }]} numberOfLines={2}>
                {title}
            </Text>

            <Text style={[styles.count, { color: c.count }]}>{count} {itemLabel}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: {
        flex: 1,
        height: 112,
        borderRadius: 16,
        borderWidth: 1,
        padding: 12,
        justifyContent: "space-between",
    },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start" },
    iconWrap: {
        width: 34,
        height: 34,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#fff",
        borderWidth: 1,
        borderColor: "rgba(0,0,0,0.06)",
    },
    title: { fontSize: 14, fontWeight: "800", lineHeight: 18 },
    count: { fontSize: 12, fontWeight: "700" },
});