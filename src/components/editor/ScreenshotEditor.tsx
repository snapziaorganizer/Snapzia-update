import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    Image,
    LayoutChangeEvent,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as MediaLibrary from "expo-media-library";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import type { ScreenshotItem } from "../../data/mockScreenshots";
import { useTranslation } from "../../i18n/useTranslation";
import CropBar from "./CropBar";
import CropOverlay, { CROP_PAD } from "./CropOverlay";
import DrawBar, { DRAW_COLORS, DRAW_WIDTHS } from "./DrawBar";
import DrawLayer, { type DrawTool, type Stroke } from "./DrawLayer";
import EditorToolbar from "./EditorToolbar";
import { cropImageByFraction } from "./cropImage";
import type { EditorMode, Rect, Size } from "./editorTypes";
import { resolveFileUri } from "../../utils/assetUri";
import { Platform } from "react-native";

const CANVAS_MARGIN = 8;

const isLocalFile = (u: string) => u.startsWith("file://") || u.startsWith("content://") || u.startsWith("/");
const toFileUri = (u: string) => (u.startsWith("/") ? `file://${u}` : u);

type Props = {
    visible: boolean;
    item: ScreenshotItem;
    onClose: () => void;
};

// iOS'ta editor yalniz dosya adresiyle calisir; ph:// once cozulur.
export default function ScreenshotEditor(props: Props) {
    const { visible, item, onClose } = props;
    const uri = item.localUri ?? item.image;
    const needsResolve = Platform.OS === "ios" && uri.startsWith("ph://");
    const [resolved, setResolved] = useState<{ from: string; to: string } | null>(null);
    const { t } = useTranslation();

    useEffect(() => {
        if (!visible || !needsResolve) return;
        let cancelled = false;
        resolveFileUri(uri)
            .then((to) => !cancelled && setResolved({ from: uri, to }))
            .catch(() => {
                if (cancelled) return;
                Alert.alert(t("common.errorTitle"), t("editor.loadFailed"));
                onClose();
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, uri]);

    if (!needsResolve) return <EditorContent {...props} />;
    if (!visible || resolved?.from !== uri) return null;
    return <EditorContent {...props} item={{ ...item, localUri: resolved.to }} />;
}

function EditorContent({ visible, item, onClose }: Props) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

    const sourceUri = item.localUri ?? item.image;

    const [mode, setMode] = useState<EditorMode>("crop");
    // Her uygulanan kırpma yeni bir uri ekler; ilk eleman orijinal görseldir.
    const [history, setHistory] = useState<string[]>([sourceUri]);
    const workingUri = history[history.length - 1];

    const [imageSize, setImageSize] = useState<Size | null>(null);
    const [areaSize, setAreaSize] = useState<Size | null>(null);
    const [loading, setLoading] = useState(true);

    const [applying, setApplying] = useState(false);
    const [saving, setSaving] = useState(false);
    const [savedVisible, setSavedVisible] = useState(false);
    const dialogAnim = useRef(new Animated.Value(0)).current;
    const [cropDirty, setCropDirty] = useState(false);
    const [resetKey, setResetKey] = useState(0);
    const cropRectRef = useRef<Rect | null>(null);

    // Çizim: koordinatlar görsel oranı (0..1). Kırpma, çizgi yokken yapılır (önce kırp, sonra çiz).
    const [strokes, setStrokes] = useState<Stroke[]>([]);
    const [undoStack, setUndoStack] = useState<Stroke[][]>([]);
    const [redoStack, setRedoStack] = useState<Stroke[][]>([]);
    const [tool, setTool] = useState<DrawTool>("pen");
    const [color, setColor] = useState(DRAW_COLORS[0]);
    const [widthIdx, setWidthIdx] = useState(1);
    const canvasRef = useRef<View>(null);

    const hasChanges = history.length > 1 || strokes.length > 0;

    // Editör açılıp kapanırken sıfırla
    useEffect(() => {
        setMode("crop");
        setHistory([sourceUri]);
        setCropDirty(false);
        setApplying(false);
        setSaving(false);
        setSavedVisible(false);
        dialogAnim.setValue(0);
        setStrokes([]);
        setUndoStack([]);
        setRedoStack([]);
        setTool("pen");
    }, [visible, sourceUri]);

    // Görselin gerçek piksel boyutunu oku (her kırpmadan sonra yeniden)
    useEffect(() => {
        if (!visible) return;
        let cancelled = false;

        setLoading(true);
        setImageSize(null);

        Image.getSize(
            workingUri,
            (width, height) => {
                if (cancelled) return;
                setImageSize({ width, height });
                setLoading(false);
            },
            () => {
                if (cancelled) return;
                setLoading(false);
                Alert.alert(t("common.errorTitle"), t("editor.loadFailed"));
                onClose();
            }
        );

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, workingUri]);

    const onAreaLayout = (e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setAreaSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
    };

    // Görseli alana oranını bozmadan sığdır (kırpma tutamaçları için kenarlarda CROP_PAD boşluk bırak).
    // fit.scale = ekrandaki birim / gerçek piksel
    const fit = useMemo(() => {
        if (!imageSize || !areaSize) return null;
        const inset = (CANVAS_MARGIN + CROP_PAD) * 2;
        const maxW = areaSize.width - inset;
        const maxH = areaSize.height - inset;
        if (maxW <= 0 || maxH <= 0) return null;
        const scale = Math.min(maxW / imageSize.width, maxH / imageSize.height);
        return { width: imageSize.width * scale, height: imageSize.height * scale, scale };
    }, [imageSize, areaSize]);

    const handleRectChange = useCallback((rect: Rect, isFull: boolean) => {
        cropRectRef.current = rect;
        setCropDirty(!isFull);
    }, []);

    const handleApplyCrop = async () => {
        const rect = cropRectRef.current;
        if (!rect || !fit || !imageSize || applying) return;

        setApplying(true);
        try {
            // Ekran birimi → görselin oranı (0..1). Piksele çevirmeyi cropImage,
            // manipulator'ın kendi okuduğu boyuta göre yapar.
            const fraction = {
                x: rect.x / fit.width,
                y: rect.y / fit.height,
                w: rect.w / fit.width,
                h: rect.h / fit.height,
            };

            const result = await cropImageByFraction(workingUri, fraction);

            if (__DEV__) {
                console.log("[crop]", JSON.stringify({
                    box: { w: fit.width, h: fit.height },
                    rect,
                    fraction,
                    getSize: imageSize,
                    manipulatorSize: { w: result.sourceWidth, h: result.sourceHeight },
                    pixelRect: result.pixelRect,
                    out: { w: result.outWidth, h: result.outHeight },
                }));
            }

            setHistory((h) => [...h, result.uri]);
        } catch {
            Alert.alert(t("common.errorTitle"), t("editor.cropFailed"));
        } finally {
            setApplying(false);
        }
    };

    const handleUndo = () => {
        setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
    };

    // ── Çizim işlemleri ───────────────────────────────────────────────────────
    const commitStrokes = (next: Stroke[]) => {
        setUndoStack((u) => [...u, strokes]);
        setRedoStack([]);
        setStrokes(next);
    };

    const handleStrokeEnd = (s: Stroke) => commitStrokes([...strokes, s]);
    const handleErase = (ids: number[]) => commitStrokes(strokes.filter((s) => !ids.includes(s.id)));
    const handleClearDrawing = () => commitStrokes([]);

    const handleDrawUndo = () => {
        if (!undoStack.length) return;
        setRedoStack((r) => [...r, strokes]);
        setStrokes(undoStack[undoStack.length - 1]);
        setUndoStack((u) => u.slice(0, -1));
    };

    const handleDrawRedo = () => {
        if (!redoStack.length) return;
        setUndoStack((u) => [...u, strokes]);
        setStrokes(redoStack[redoStack.length - 1]);
        setRedoStack((r) => r.slice(0, -1));
    };

    useEffect(() => {
        if (!savedVisible) return;
        Animated.spring(dialogAnim, { toValue: 1, useNativeDriver: true, friction: 7, tension: 80 }).start();
    }, [savedVisible, dialogAnim]);

    const requestClose = () => {
        if (savedVisible) {
            onClose();
            return;
        }
        if (!hasChanges) {
            onClose();
            return;
        }
        Alert.alert(t("editor.discardTitle"), t("editor.discardBody"), [
            { text: t("editor.keepEditing"), style: "cancel" },
            { text: t("editor.discardConfirm"), style: "destructive", onPress: onClose },
        ]);
    };

    // Çizgi yoksa ve çalışma görseli yerel bir dosyaysa onu, aksi halde görsel + çizimi (blur dahil)
    // orijinal piksel boyutunda PNG olarak verir.
    const exportEdited = async (): Promise<string> => {
        if (strokes.length === 0 && isLocalFile(workingUri)) return workingUri;
        if (!canvasRef.current || !imageSize) throw new Error("canvas not ready");
        return captureRef(canvasRef, {
            format: "png",
            quality: 1,
            result: "tmpfile",
            width: imageSize.width,
            height: imageSize.height,
        });
    };

    const handleSave = async () => {
        if (saving) return;
        setSaving(true);
        try {
            // Sadece yazma izni yeterli (iOS'ta "Fotoğrafları ekle" izni)
            const perm = await MediaLibrary.requestPermissionsAsync(true);
            if (!perm.granted) {
                Alert.alert(t("common.errorTitle"), t("editor.galleryPermission"));
                return;
            }

            const uri = toFileUri(await exportEdited());
            await MediaLibrary.saveToLibraryAsync(uri);
            if (__DEV__) console.log("[editor] saved to gallery", uri);
            // madde 5: createEditedCopy(uri) + addScreenshot

            setSavedVisible(true);
        } catch {
            Alert.alert(t("common.errorTitle"), t("common.saveFailed"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={requestClose}>
            <View style={[styles.root, { paddingTop: insets.top }]}>
                <View style={styles.topBar}>
                    <Pressable style={styles.iconBtn} onPress={requestClose} hitSlop={10}>
                        <Ionicons name="close" size={22} color="#fff" />
                    </Pressable>

                    <Text style={styles.topTitle}>{t("editor.title")}</Text>

                    <Pressable
                        style={[styles.saveBtn, (!hasChanges || saving) && styles.saveBtnDisabled]}
                        disabled={!hasChanges || saving}
                        onPress={handleSave}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <Text style={styles.saveText}>{t("common.save")}</Text>
                        )}
                    </Pressable>
                </View>

                <View style={styles.canvasArea} onLayout={onAreaLayout}>
                    {loading && <ActivityIndicator color="#fff" />}

                    {!loading && fit && (
                        <View
                            style={{
                                width: fit.width + CROP_PAD * 2,
                                height: fit.height + CROP_PAD * 2,
                                padding: CROP_PAD,
                            }}
                        >
                            {/* Dışa aktarmada yakalanan alan: görsel + çizim (kırpma tutamaçları dışarıda) */}
                            <View ref={canvasRef} collapsable={false} style={{ width: fit.width, height: fit.height }}>
                                <Image
                                    source={{ uri: workingUri }}
                                    style={StyleSheet.absoluteFill}
                                    resizeMode="contain"
                                />
                                <DrawLayer
                                    boxW={fit.width}
                                    boxH={fit.height}
                                    imageUri={workingUri}
                                    strokes={strokes}
                                    active={mode === "draw"}
                                    tool={tool}
                                    color={color}
                                    width={DRAW_WIDTHS[widthIdx]}
                                    onStrokeEnd={handleStrokeEnd}
                                    onErase={handleErase}
                                />
                            </View>

                            {mode === "crop" && (
                                <CropOverlay
                                    key={workingUri}
                                    boxW={fit.width}
                                    boxH={fit.height}
                                    resetKey={resetKey}
                                    onRectChange={handleRectChange}
                                />
                            )}
                        </View>
                    )}
                </View>

                {mode === "crop" && (
                    <CropBar
                        canUndo={history.length > 1 && !applying && !loading && strokes.length === 0}
                        canApply={cropDirty && !applying && !loading && strokes.length === 0}
                        applying={applying}
                        onUndo={handleUndo}
                        onReset={() => setResetKey((k) => k + 1)}
                        onApply={handleApplyCrop}
                    />
                )}

                {mode === "draw" && (
                    <DrawBar
                        tool={tool}
                        color={color}
                        widthIdx={widthIdx}
                        canUndo={undoStack.length > 0}
                        canRedo={redoStack.length > 0}
                        canClear={strokes.length > 0}
                        onColor={(c) => {
                            setColor(c);
                            setTool((p) => (p === "eraser" ? "pen" : p));
                        }}
                        onWidth={(i) => {
                            setWidthIdx(i);
                            setTool((p) => (p === "eraser" ? "pen" : p));
                        }}
                        onTool={(next) => setTool((p) => (next === "eraser" && p === "eraser" ? "pen" : next))}
                        onUndo={handleDrawUndo}
                        onRedo={handleDrawRedo}
                        onClear={handleClearDrawing}
                    />
                )}

                <EditorToolbar mode={mode} onChangeMode={setMode} bottomInset={insets.bottom} />

                {savedVisible && (
                    <Animated.View style={[styles.dialogOverlay, { opacity: dialogAnim }]}>
                        <Animated.View
                            style={[
                                styles.dialogCard,
                                { transform: [{ scale: dialogAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
                            ]}
                        >
                            <View style={styles.dialogIconWrap}>
                                <Ionicons name="checkmark" size={36} color="#34C759" />
                            </View>
                            <Text style={styles.dialogTitle}>{t("editor.savedToGallery")}</Text>
                            <Pressable style={styles.dialogBtn} onPress={onClose}>
                                <Text style={styles.dialogBtnText}>{t("common.ok")}</Text>
                            </Pressable>
                        </Animated.View>
                    </Animated.View>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: "#0F1115" },

    topBar: {
        height: 56,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    iconBtn: {
        width: 38,
        height: 38,
        borderRadius: 14,
        backgroundColor: "rgba(255,255,255,0.1)",
        alignItems: "center",
        justifyContent: "center",
    },
    topTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
    saveBtn: {
        height: 38,
        paddingHorizontal: 16,
        borderRadius: 12,
        minWidth: 64,
        backgroundColor: "#2F80ED",
        alignItems: "center",
        justifyContent: "center",
    },
    saveBtnDisabled: { opacity: 0.4 },
    saveText: { color: "#fff", fontWeight: "900", fontSize: 13 },

    canvasArea: { flex: 1, alignItems: "center", justifyContent: "center" },

    dialogOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.65)",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
    },
    dialogCard: {
        width: "100%",
        maxWidth: 320,
        alignItems: "center",
        paddingTop: 28,
        paddingBottom: 20,
        paddingHorizontal: 20,
        borderRadius: 24,
        backgroundColor: "#1A1D24",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
    },
    dialogIconWrap: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(52,199,89,0.15)",
        marginBottom: 16,
    },
    dialogTitle: { color: "#fff", fontSize: 17, fontWeight: "800", textAlign: "center", marginBottom: 22 },
    dialogBtn: {
        alignSelf: "stretch",
        height: 46,
        borderRadius: 14,
        backgroundColor: "#2F80ED",
        alignItems: "center",
        justifyContent: "center",
    },
    dialogBtnText: { color: "#fff", fontWeight: "900", fontSize: 14 },
});