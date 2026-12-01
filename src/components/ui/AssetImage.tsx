import { Image as ExpoImage } from "expo-image";
import { Image, Platform, type ImageProps } from "react-native";

// React Native Image iOS'ta ph:// adresini acamaz; yalniz o durumda expo-image kullanilir.
export default function AssetImage(props: ImageProps) {
    const uri = (props.source as { uri?: string } | undefined)?.uri;
    if (Platform.OS !== "ios" || !uri?.startsWith("ph://")) return <Image {...props} />;

    const { source, style, resizeMode } = props;
    const fit = resizeMode === "contain" ? "contain" : resizeMode === "stretch" ? "fill" : "cover";
    return <ExpoImage source={source as { uri: string }} style={style as object} contentFit={fit} />;
}
