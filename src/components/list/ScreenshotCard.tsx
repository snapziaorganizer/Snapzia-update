import React, { useMemo } from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AssetImage from "../ui/AssetImage";
import { fg, themed } from "../../theme/theme";
import { useTranslation } from "../../i18n/useTranslation";
import { detectUpcomingDate } from "../../utils/detectDate";
import { tapHaptic } from "../../utils/haptics";

export type CardSize = "small" | "medium" | "large";

type ScreenshotCardProps = {
    id: string;
    image: string;
    localUri?: string;
    title: string;
    categoryKey: string;

    onPress?: () => void;
    onLongPress?: () => void;

    size?: CardSize;

    favoriteActive?: boolean;
    onToggleFavorite?: (id: string) => void;
    showFavoriteButton?: boolean;

    compact?: boolean;
    isSavedLocally?: boolean;

    // metinde yaklasan tarih varsa rozet gosterilir
    text?: string;
    createdAt?: number;

    // selection mode
    selectionMode?: boolean;
    selected?: boolean;
};

function getImageHeight(size: CardSize) {
    if (size === "small") return 105;
    if (size === "large") return 220;
    return 130;
}

function getTitleFontSize(size: CardSize) {
    if (size === "small") return 12;
    if (size === "large") return 16;
    return 13;
}

function getSubFontSize(size: CardSize) {
    if (size === "small") return 10;
    if (size === "large") return 12;
    return 11;
}

export default function ScreenshotCard({
    id,
    image,
    localUri,
    title,
    categoryKey,
    onPress,
    onLongPress,
    size = "medium",
    favoriteActive = false,
    onToggleFavorite,
    showFavoriteButton = true,
    compact = false,
    isSavedLocally = false,
    text,
    createdAt,
    selectionMode = false,
    selected = false,
}: ScreenshotCardProps) {
    const imageHeight = compact ? 150 : getImageHeight(size);
    const titleFontSize = getTitleFontSize(size);
    const subFontSize = getSubFontSize(size);
    const displayUri = localUri ?? image;
    const { language } = useTranslation();
    const hasDate = useMemo(
        () => !!detectUpcomingDate(text, { createdAt, language }),
        [text, createdAt, language]
    );

    return (
        <Pressable
            style={[styles.card, compact && styles.cardCompact, selected && styles.cardSelected]}
            onPress={onPress}
            onLongPress={
                onLongPress &&
                (() => {
                    tapHaptic();
                    onLongPress();
                })
            }
            delayLongPress={260}
        >
            <View style={{ position: "relative" }}>
                <AssetImage
                    source={{ uri: displayUri }}
                    style={[styles.image, { height: imageHeight }, selected && styles.imageSelected]}
                />
                {isSavedLocally && !selectionMode && (
                    <View style={styles.savedBadge}>
                        <Ionicons name="cloud-done" size={12} color="#fff" />
                    </View>
                )}
                {hasDate && (
                    <View style={styles.dateBadge}>
                        <Ionicons name="calendar" size={12} color="#fff" />
                    </View>
                )}
                {selectionMode && (
                    <View style={[styles.checkCircle, selected && styles.checkCircleActive]}>
                        {selected && <Ionicons name="checkmark" size={14} color="#fff" />}
                    </View>
                )}
            </View>

            {!compact && (
                <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.title, { fontSize: titleFontSize }]} numberOfLines={1}>
                            {title}
                        </Text>
                        <Text style={[styles.sub, { fontSize: subFontSize }]} numberOfLines={1}>
                            {categoryKey}
                        </Text>
                    </View>

                    {showFavoriteButton && !!onToggleFavorite && (
                        <Pressable onPress={() => {
                            tapHaptic();
                            onToggleFavorite(id);
                        }} hitSlop={10} style={styles.favBtn}>
                            <Ionicons
                                name={favoriteActive ? "heart" : "heart-outline"}
                                size={18}
                                color={favoriteActive ? fg("#E74C3C") : fg("#111")}
                            />
                        </Pressable>
                    )}
                </View>
            )}
        </Pressable>
    );
}

const styles = themed({
    card: {
        flex: 1,
        backgroundColor: "#F7F8FA",
        borderRadius: 14,
        padding: 10,
        margin: 6,
    },
    cardCompact: {
        margin: 0,
        padding: 0,
        borderRadius: 14,
        overflow: "hidden",
    },
    image: {
        width: "100%",
        borderRadius: 12,
        marginBottom: 8,
        backgroundColor: "#E5E7EB",
    },
    row: { flexDirection: "row", alignItems: "center", gap: 10 },
    title: { fontWeight: "800", color: "#111" },
    sub: { color: "#6B7280", marginTop: 2 },
    cardSelected: {
        borderWidth: 2,
        borderColor: "#2F80ED",
    },
    imageSelected: {
        opacity: 0.85,
    },
    checkCircle: {
        position: "absolute",
        top: 8,
        right: 8,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: "rgba(255,255,255,0.9)",
        borderWidth: 2,
        borderColor: "#9AA0A6",
        alignItems: "center",
        justifyContent: "center",
    },
    checkCircleActive: {
        backgroundColor: "#2F80ED",
        borderColor: "#2F80ED",
    },
    dateBadge: {
        position: "absolute",
        top: 8,
        left: 8,
        width: 22,
        height: 22,
        borderRadius: 8,
        backgroundColor: "#7C3AED",
        alignItems: "center",
        justifyContent: "center",
    },
    savedBadge: {
        position: "absolute",
        bottom: 14,
        left: 8,
        backgroundColor: "#2F80ED",
        borderRadius: 8,
        width: 22,
        height: 22,
        alignItems: "center",
        justifyContent: "center",
    },
    favBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: "#fff",
        alignItems: "center",
        justifyContent: "center",
    },
});