import React from "react";
import { Modal, View, StyleSheet, Pressable, StatusBar, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AssetImage from "./AssetImage";

type Props = {
    visible: boolean;
    uri: string;
    onClose: () => void;
};

export default function ImageViewerModal({ visible, uri, onClose }: Props) {
    const insets = useSafeAreaInsets();

    return (
        <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
            <StatusBar hidden={Platform.OS === "ios"} />
            <View style={styles.overlay}>
                {/* close button */}
                <Pressable style={[styles.closeBtn, { top: Math.max(44, insets.top + 12) }]} onPress={onClose} hitSlop={12}>
                    <Ionicons name="close" size={26} color="#fff" />
                </Pressable>

                {/* tap anywhere to close (except close button area) */}
                <Pressable style={styles.content} onPress={onClose}>
                    <AssetImage source={{ uri }} style={styles.image} resizeMode="contain" />
                </Pressable>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.96)",
    },
    closeBtn: {
        position: "absolute",
        right: 18,
        zIndex: 10,
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.12)",
    },
    content: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 10,
    },
    image: {
        width: "100%",
        height: "100%",
    },
});