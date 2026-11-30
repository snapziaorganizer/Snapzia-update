import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type Props = {
    title: string;
    description: string;
};

export default function EmptyState({ title, description }: Props) {
    return (
        <View style={styles.wrap}>
            <View style={styles.iconWrap}>
                <Ionicons name="images-outline" size={26} color="#2F80ED" />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.desc}>{description}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 18,
        paddingTop: 36,
    },
    iconWrap: {
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 12,
    },
    title: { fontSize: 16, fontWeight: "800", color: "#111", marginBottom: 6, textAlign: "center" },
    desc: { fontSize: 13, lineHeight: 19, color: "#6B7280", textAlign: "center" },
});