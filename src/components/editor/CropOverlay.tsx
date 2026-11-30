import { useCallback, useEffect, useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import type { Rect } from "./editorTypes";

// Tutamaçların dokunma alanı görsel kutusunun dışına taştığı için
// editör, görselin etrafına bu kadar boşluk bırakır (Android sınır dışı dokunmayı almaz).
export const CROP_PAD = 24;

const MIN_SIZE = 48; // kırpma alanının minimum kenarı (ekran birimi)
const CORNER_HIT = 44;
const EDGE_HIT = 28;

type Kind = "move" | "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r";

const FLAGS: Record<Exclude<Kind, "move">, { l?: 1; r?: 1; t?: 1; b?: 1 }> = {
    tl: { l: 1, t: 1 },
    tr: { r: 1, t: 1 },
    bl: { l: 1, b: 1 },
    br: { r: 1, b: 1 },
    t: { t: 1 },
    b: { b: 1 },
    l: { l: 1 },
    r: { r: 1 },
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

function applyDelta(kind: Kind, start: Rect, dx: number, dy: number, W: number, H: number): Rect {
    if (kind === "move") {
        return {
            x: clamp(start.x + dx, 0, W - start.w),
            y: clamp(start.y + dy, 0, H - start.h),
            w: start.w,
            h: start.h,
        };
    }

    const min = Math.min(MIN_SIZE, W, H);
    const f = FLAGS[kind];

    let left = start.x;
    let right = start.x + start.w;
    let top = start.y;
    let bottom = start.y + start.h;

    if (f.l) left = clamp(start.x + dx, 0, right - min);
    if (f.r) right = clamp(start.x + start.w + dx, left + min, W);
    if (f.t) top = clamp(start.y + dy, 0, bottom - min);
    if (f.b) bottom = clamp(start.y + start.h + dy, top + min, H);

    return { x: left, y: top, w: right - left, h: bottom - top };
}

function DragZone({
    style,
    onStart,
    onDelta,
}: {
    style: StyleProp<ViewStyle>;
    onStart: () => void;
    onDelta: (dx: number, dy: number) => void;
}) {
    const cb = useRef({ onStart, onDelta });
    cb.current = { onStart, onDelta };

    const responder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: () => cb.current.onStart(),
            onPanResponderMove: (_, g) => cb.current.onDelta(g.dx, g.dy),
        })
    ).current;

    return <View style={style} {...responder.panHandlers} />;
}

type Props = {
    boxW: number; // görselin ekrandaki genişliği
    boxH: number; // görselin ekrandaki yüksekliği
    resetKey: number; // değişince çerçeve tüm görsele döner
    onRectChange: (rect: Rect, isFull: boolean) => void;
};

export default function CropOverlay({ boxW, boxH, resetKey, onRectChange }: Props) {
    const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: boxW, h: boxH });

    const rectRef = useRef(rect);
    rectRef.current = rect;
    const startRef = useRef(rect);

    const changeRef = useRef(onRectChange);
    changeRef.current = onRectChange;

    useEffect(() => {
        setRect({ x: 0, y: 0, w: boxW, h: boxH });
    }, [boxW, boxH, resetKey]);

    useEffect(() => {
        const isFull = rect.x <= 0.5 && rect.y <= 0.5 && rect.w >= boxW - 1 && rect.h >= boxH - 1;
        changeRef.current(rect, isFull);
    }, [rect, boxW, boxH]);

    const begin = useCallback(() => {
        startRef.current = rectRef.current;
    }, []);

    const drag = (kind: Kind) => (dx: number, dy: number) => {
        setRect(applyDelta(kind, startRef.current, dx, dy, boxW, boxH));
    };

    const P = CROP_PAD;
    const { x, y, w, h } = rect;

    const edgeW = Math.max(0, w - CORNER_HIT);
    const edgeH = Math.max(0, h - CORNER_HIT);

    const zone = (left: number, top: number, width: number, height: number): ViewStyle => ({
        position: "absolute",
        left,
        top,
        width,
        height,
    });

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {/* Kırpılacak alanın dışını karart */}
            <View pointerEvents="none" style={[styles.dim, zone(P, P, boxW, y)]} />
            <View pointerEvents="none" style={[styles.dim, zone(P, P + y + h, boxW, boxH - (y + h))]} />
            <View pointerEvents="none" style={[styles.dim, zone(P, P + y, x, h)]} />
            <View pointerEvents="none" style={[styles.dim, zone(P + x + w, P + y, boxW - (x + w), h)]} />

            {/* Dokunma bölgeleri: önce gövde, sonra kenarlar, en üstte köşeler */}
            <DragZone style={zone(P + x, P + y, w, h)} onStart={begin} onDelta={drag("move")} />

            <DragZone style={zone(P + x + CORNER_HIT / 2, P + y - EDGE_HIT / 2, edgeW, EDGE_HIT)} onStart={begin} onDelta={drag("t")} />
            <DragZone style={zone(P + x + CORNER_HIT / 2, P + y + h - EDGE_HIT / 2, edgeW, EDGE_HIT)} onStart={begin} onDelta={drag("b")} />
            <DragZone style={zone(P + x - EDGE_HIT / 2, P + y + CORNER_HIT / 2, EDGE_HIT, edgeH)} onStart={begin} onDelta={drag("l")} />
            <DragZone style={zone(P + x + w - EDGE_HIT / 2, P + y + CORNER_HIT / 2, EDGE_HIT, edgeH)} onStart={begin} onDelta={drag("r")} />

            <DragZone style={zone(P + x - CORNER_HIT / 2, P + y - CORNER_HIT / 2, CORNER_HIT, CORNER_HIT)} onStart={begin} onDelta={drag("tl")} />
            <DragZone style={zone(P + x + w - CORNER_HIT / 2, P + y - CORNER_HIT / 2, CORNER_HIT, CORNER_HIT)} onStart={begin} onDelta={drag("tr")} />
            <DragZone style={zone(P + x - CORNER_HIT / 2, P + y + h - CORNER_HIT / 2, CORNER_HIT, CORNER_HIT)} onStart={begin} onDelta={drag("bl")} />
            <DragZone style={zone(P + x + w - CORNER_HIT / 2, P + y + h - CORNER_HIT / 2, CORNER_HIT, CORNER_HIT)} onStart={begin} onDelta={drag("br")} />

            {/* Görseller (dokunmaya kapalı) */}
            <View pointerEvents="none" style={[styles.frame, zone(P + x, P + y, w, h)]}>
                <View style={[styles.gridV, { left: "33.33%" }]} />
                <View style={[styles.gridV, { left: "66.66%" }]} />
                <View style={[styles.gridH, { top: "33.33%" }]} />
                <View style={[styles.gridH, { top: "66.66%" }]} />
            </View>

            <View pointerEvents="none" style={[styles.cornerMark, styles.cTL, { left: P + x - 2, top: P + y - 2 }]} />
            <View pointerEvents="none" style={[styles.cornerMark, styles.cTR, { left: P + x + w - 20, top: P + y - 2 }]} />
            <View pointerEvents="none" style={[styles.cornerMark, styles.cBL, { left: P + x - 2, top: P + y + h - 20 }]} />
            <View pointerEvents="none" style={[styles.cornerMark, styles.cBR, { left: P + x + w - 20, top: P + y + h - 20 }]} />

            <View pointerEvents="none" style={[styles.barH, { left: P + x + w / 2 - 13, top: P + y - 2 }]} />
            <View pointerEvents="none" style={[styles.barH, { left: P + x + w / 2 - 13, top: P + y + h - 2 }]} />
            <View pointerEvents="none" style={[styles.barV, { left: P + x - 2, top: P + y + h / 2 - 13 }]} />
            <View pointerEvents="none" style={[styles.barV, { left: P + x + w - 2, top: P + y + h / 2 - 13 }]} />
        </View>
    );
}

const styles = StyleSheet.create({
    dim: { backgroundColor: "rgba(0,0,0,0.6)" },
    frame: { borderWidth: 1.5, borderColor: "#fff" },
    gridV: { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,255,255,0.35)" },
    gridH: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,255,255,0.35)" },

    cornerMark: { position: "absolute", width: 22, height: 22, borderColor: "#fff" },
    cTL: { borderTopWidth: 4, borderLeftWidth: 4 },
    cTR: { borderTopWidth: 4, borderRightWidth: 4 },
    cBL: { borderBottomWidth: 4, borderLeftWidth: 4 },
    cBR: { borderBottomWidth: 4, borderRightWidth: 4 },

    barH: { position: "absolute", width: 26, height: 4, borderRadius: 2, backgroundColor: "#fff" },
    barV: { position: "absolute", width: 4, height: 26, borderRadius: 2, backgroundColor: "#fff" },
});