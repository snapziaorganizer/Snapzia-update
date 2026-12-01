import { useEffect, useMemo, useState } from "react";
import { View, Text, FlatList, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useScreenshots } from "../src/store/screenshots";
import { useVisibleDuplicates } from "../src/hooks/useVisibleDuplicates";
import { useTranslation } from "../src/i18n/useTranslation";
import AssetImage from "../src/components/ui/AssetImage";
import { fg, themed } from "../src/theme/theme";
import { formatSize, sumFileSizes } from "../src/utils/fileSize";

export default function DuplicatesScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { removeMultiple } = useScreenshots();
    const { duplicateGroups } = useVisibleDuplicates();
    const { t, language } = useTranslation();

    // Her grupta en yeni olan ilk sirada: "Korunacak" rozeti ve silme ayni ogeyi kullanir
    const groups = useMemo(
        () => duplicateGroups.map((g) => [...g].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))),
        [duplicateGroups]
    );
    const copyCount = useMemo(() => groups.reduce((n, g) => n + g.length - 1, 0), [groups]);

    // Kopyalarin kapladigi yer (okunabilirse). Uygulamadan silmek galerideki dosyayi silmez.
    const [copyBytes, setCopyBytes] = useState<number | null>(null);
    useEffect(() => {
        let alive = true;
        sumFileSizes(groups.flatMap((g) => g.slice(1))).then((n) => alive && setCopyBytes(n));
        return () => { alive = false; };
    }, [groups]);

    const handleDeleteGroup = (groupIndex: number) => {
        removeMultiple(groups[groupIndex].slice(1).map((s) => s.id));
    };

    const handleDeleteAll = () => {
        removeMultiple(groups.flatMap((g) => g.slice(1).map((s) => s.id)));
    };

    return (
        <View style={[styles.container, { paddingTop: Math.max(16, insets.top + 10) }]}>
            {/* Header */}
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
                    <Ionicons name="chevron-back" size={22} color={fg("#111")} />
                </Pressable>
                <View style={styles.headerTextWrap}>
                    <Text style={styles.headerTitle}>{t("duplicates.screenTitle")}</Text>
                    <Text style={styles.headerSub}>
                        {t("duplicates.groupsFound", { count: duplicateGroups.length })}
                    </Text>
                    {copyBytes !== null && groups.length > 0 && (
                        <Text style={styles.headerReport}>
                            {t("duplicates.report", { count: copyCount, size: formatSize(copyBytes) })}
                        </Text>
                    )}
                </View>
                {duplicateGroups.length > 0 && (
                    <Pressable onPress={handleDeleteAll} style={styles.deleteAllBtn}>
                        <Text style={styles.deleteAllText}>{t("duplicates.deleteAll")}</Text>
                    </Pressable>
                )}
            </View>

            {duplicateGroups.length === 0 ? (
                <View style={styles.emptyWrap}>
                    <View style={styles.emptyIconWrap}>
                        <Ionicons name="checkmark-circle-outline" size={36} color={fg("#2F80ED")} />
                    </View>
                    <Text style={styles.emptyTitle}>{t("duplicates.emptyTitle")}</Text>
                    <Text style={styles.emptyDesc}>{t("duplicates.emptyDesc")}</Text>
                </View>
            ) : (
                <FlatList
                    data={groups}
                    keyExtractor={(_, i) => String(i)}
                    contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item: group, index: groupIndex }) => (
                        <View style={styles.groupCard}>
                            <View style={styles.groupHeader}>
                                <View style={styles.groupBadge}>
                                    <Text style={styles.groupBadgeText}>{group.length}</Text>
                                </View>
                                <Text style={styles.groupTitle} numberOfLines={1}>
                                    {group[0].title}
                                </Text>
                                <Pressable
                                    style={styles.groupDeleteBtn}
                                    onPress={() => handleDeleteGroup(groupIndex)}
                                >
                                    <Ionicons name="trash-outline" size={15} color={fg("#E53935")} />
                                    <Text style={styles.groupDeleteText}>{t("duplicates.deleteGroup")}</Text>
                                </Pressable>
                            </View>

                            <View style={styles.previewRow}>
                                {group.map((ss, idx) => (
                                    <View key={ss.id} style={styles.previewWrap}>
                                        <AssetImage
                                            source={{ uri: ss.localUri ?? ss.image }}
                                            style={styles.previewImage}
                                            resizeMode="cover"
                                        />
                                        {idx === 0 && (
                                            <View style={styles.keepBadge}>
                                                <Text style={styles.keepBadgeText}>{t("duplicates.keepBadge")}</Text>
                                            </View>
                                        )}
                                        {idx > 0 && (
                                            <View style={styles.dupBadge}>
                                                <Text style={styles.dupBadgeText}>{t("duplicates.dupBadge")}</Text>
                                            </View>
                                        )}
                                        {ss.createdAt ? (
                                            <Text style={styles.previewDate}>
                                                {new Date(ss.createdAt).toLocaleTimeString(language, {
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                })}
                                            </Text>
                                        ) : null}
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}
                />
            )}
        </View>
    );
}

const styles = themed({
    container: { flex: 1, backgroundColor: "#fff", paddingHorizontal: 16 },

    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 18,
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
    },
    headerTextWrap: { flex: 1 },
    headerTitle: { fontSize: 16, fontWeight: "800", color: "#111" },
    headerSub: { fontSize: 12, color: "#9AA0A6", fontWeight: "600", marginTop: 1 },
    headerReport: { fontSize: 12, color: "#2F80ED", fontWeight: "700", marginTop: 2 },
    deleteAllBtn: {
        backgroundColor: "#FFF0F0",
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    deleteAllText: { fontSize: 12, fontWeight: "700", color: "#E53935" },

    emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
    emptyIconWrap: {
        width: 72,
        height: 72,
        borderRadius: 22,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    emptyTitle: { fontSize: 17, fontWeight: "800", color: "#111" },
    emptyDesc: { fontSize: 13, color: "#6B7280", textAlign: "center" },

    groupCard: {
        backgroundColor: "#F7F9FC",
        borderRadius: 16,
        padding: 14,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    groupHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 12,
    },
    groupBadge: {
        width: 26,
        height: 26,
        borderRadius: 8,
        backgroundColor: "#FFE4E1",
        alignItems: "center",
        justifyContent: "center",
    },
    groupBadgeText: { fontSize: 12, fontWeight: "800", color: "#E53935" },
    groupTitle: { flex: 1, fontSize: 13, fontWeight: "700", color: "#111" },
    groupDeleteBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "#FFF0F0",
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 5,
    },
    groupDeleteText: { fontSize: 11, fontWeight: "700", color: "#E53935" },

    previewRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
    previewWrap: { position: "relative", width: 90 },
    previewImage: {
        width: 90,
        height: 160,
        borderRadius: 10,
        backgroundColor: "#E8EDF5",
    },
    keepBadge: {
        position: "absolute",
        top: 6,
        left: 4,
        backgroundColor: "#2F80ED",
        borderRadius: 6,
        paddingHorizontal: 5,
        paddingVertical: 2,
    },
    keepBadgeText: { fontSize: 9, fontWeight: "800", color: "#fff" },
    dupBadge: {
        position: "absolute",
        top: 6,
        left: 4,
        backgroundColor: "#E53935",
        borderRadius: 6,
        paddingHorizontal: 5,
        paddingVertical: 2,
    },
    dupBadgeText: { fontSize: 9, fontWeight: "800", color: "#fff" },
    previewDate: {
        fontSize: 10,
        color: "#6B7280",
        fontWeight: "600",
        textAlign: "center",
        marginTop: 4,
    },
});