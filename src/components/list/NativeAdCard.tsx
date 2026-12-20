import React, { useEffect } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { View, Text, Image } from "react-native";
import {
    NativeAdView,
    NativeAsset,
    NativeAssetType,
    NativeMediaView,
} from "react-native-google-mobile-ads";
import { useNativeAd, logNativeRendered } from "../../hooks/useAdManager";
import { themed } from "../../theme/theme";

export default function NativeAdCard({ slot, visible = true }: { slot?: string; visible?: boolean }) {
    const { nativeAd } = useNativeAd(slot, visible);
    const { t } = useTranslation();

    useEffect(() => {
        if (nativeAd) logNativeRendered(slot ?? "default");
    }, [nativeAd, slot]);

    // Reklam gelene kadar 1px'lik yer tutucu: yüksekliği sıfır olan satırı FlatList "görünür"
    // saymaz (0/0), o zaman reklam hiç istenmez. Premium'da da 1px zararsızdır.
    if (!nativeAd) return <View style={{ height: 1 }} />;

    return (
        <NativeAdView nativeAd={nativeAd} style={styles.container}>
            {/* Üst kısım: ikon + başlık */}
            <View style={styles.header}>
                {nativeAd.icon?.url && (
                    <NativeAsset assetType={NativeAssetType.ICON}>
                        <Image source={{ uri: nativeAd.icon.url }} style={styles.icon} />
                    </NativeAsset>
                )}
                <View style={styles.headerText}>
                    <NativeAsset assetType={NativeAssetType.HEADLINE}>
                        <Text style={styles.headline} numberOfLines={1}>
                            {nativeAd.headline}
                        </Text>
                    </NativeAsset>
                    {nativeAd.advertiser && (
                        <NativeAsset assetType={NativeAssetType.ADVERTISER}>
                            <Text style={styles.advertiser} numberOfLines={1}>
                                {nativeAd.advertiser}
                            </Text>
                        </NativeAsset>
                    )}
                </View>
                <View style={styles.adBadge}>
                    <Text style={styles.adBadgeText}>{t("common.ad")}</Text>
                </View>
            </View>

            {/* Açıklama */}
            {nativeAd.body ? (
                <NativeAsset assetType={NativeAssetType.BODY}>
                    <Text style={styles.body} numberOfLines={2}>
                        {nativeAd.body}
                    </Text>
                </NativeAsset>
            ) : null}

            {/* Medya (AdMob politikası gereği zorunlu; video/görsel reklamlar için şart) */}
            <NativeMediaView style={styles.media} resizeMode="cover" />

            {/* CTA butonu — TouchableOpacity tıklamayı yutabilir, düz View kullan */}
            <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
                <View style={styles.ctaButton}>
                    <Text style={styles.ctaText}>{nativeAd.callToAction}</Text>
                </View>
            </NativeAsset>
        </NativeAdView>
    );
}

const styles = themed({
    container: {
        backgroundColor: "#F5F7FB",
        borderRadius: 14,
        padding: 14,
        marginVertical: 8,
        marginHorizontal: 2,
        borderWidth: 1,
        borderColor: "#E8EDF5",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 8,
    },
    icon: {
        width: 40,
        height: 40,
        borderRadius: 10,
        marginRight: 10,
    },
    headerText: {
        flex: 1,
    },
    headline: {
        fontSize: 14,
        fontWeight: "700",
        color: "#111",
    },
    advertiser: {
        fontSize: 12,
        color: "#888",
        marginTop: 2,
    },
    adBadge: {
        backgroundColor: "#DDE4F0",
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    adBadgeText: {
        fontSize: 10,
        fontWeight: "700",
        color: "#7A8BA8",
    },
    body: {
        fontSize: 13,
        color: "#555",
        marginBottom: 10,
        lineHeight: 18,
    },
    media: {
        width: "100%",
        height: 160,
        borderRadius: 10,
        marginBottom: 10,
        overflow: "hidden",
    },
    ctaButton: {
        backgroundColor: "#2F80ED",
        borderRadius: 10,
        paddingVertical: 10,
        alignItems: "center",
    },
    ctaText: {
        color: "#fff",
        fontWeight: "700",
        fontSize: 14,
    },
});