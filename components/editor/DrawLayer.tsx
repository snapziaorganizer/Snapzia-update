import { useRef, useState } from "react";
import { Image, PanResponder, View } from "react-native";
import Svg, { Path } from "react-native-svg";

// Tüm koordinatlar görselin oranı (0..1). Ekran boyutundan bağımsız, dışa aktarmada piksele çevrilir.
export type Pt = { x: number; y: number };
export type ShapeKind = "free" | "line" | "arrow" | "rect" | "ellipse" | "blur";
// Şekillerde (blur dahil) points = [başlangıç, bitiş]; serbest çizimde tüm noktalar.
export type Stroke = { id: number; kind: ShapeKind; color: string; width: number; points: Pt[] }; // width: görsel genişliğinin oranı
export type DrawTool = "pen" | "line" | "arrow" | "rect" | "ellipse" | "blur" | "eraser";

const ERASER_R = 0.035; // silgi yarıçapı (görsel genişliğinin oranı)
const MIN_SHAPE_PX = 6; // bundan kısa sürüklenen şekil çizilmez (yanlışlıkla dokunma)
const ELLIPSE_STEPS = 72;
const BLUR_FACTOR = 6; // blur yarıçapı = stroke.width * boxW * BLUR_FACTOR (kalınlık butonları blur şiddetini belirler)

let seq = 0;

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

type XY = [number, number];

// Bir çizgiyi/şekli ekran biriminde polyline'lara çevirir. Hem çizim hem silgi çarpışması bunu kullanır.
function polylines(s: Stroke, W: number, H: number): XY[][] {
    const pts: XY[] = s.points.map((p) => [p.x * W, p.y * H]);
    if (!pts.length) return [];

    if (s.kind === "free" || pts.length < 2) {
        return [pts.length === 1 ? [pts[0], [pts[0][0] + 0.1, pts[0][1]]] : pts];
    }

    const a = pts[0];
    const b = pts[pts.length - 1];

    switch (s.kind) {
        case "line":
            return [[a, b]];

        case "arrow": {
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            if (Math.hypot(dx, dy) < 1) return [[a, b]];
            const ang = Math.atan2(dy, dx);
            const len = Math.max(12, s.width * W * 4.5);
            const spread = Math.PI / 7; // ~26°
            const h1: XY = [b[0] - len * Math.cos(ang - spread), b[1] - len * Math.sin(ang - spread)];
            const h2: XY = [b[0] - len * Math.cos(ang + spread), b[1] - len * Math.sin(ang + spread)];
            return [[a, b], [h1, b, h2]];
        }

        case "rect":
        case "blur":
            return [[a, [b[0], a[1]], b, [a[0], b[1]], a]];

        case "ellipse": {
            const cx = (a[0] + b[0]) / 2;
            const cy = (a[1] + b[1]) / 2;
            const rx = Math.abs(b[0] - a[0]) / 2;
            const ry = Math.abs(b[1] - a[1]) / 2;
            const ring: XY[] = [];
            for (let i = 0; i <= ELLIPSE_STEPS; i++) {
                const t = (i / ELLIPSE_STEPS) * Math.PI * 2;
                ring.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
            }
            return [ring];
        }

        default:
            return [pts];
    }
}

function toPath(polys: XY[][]) {
    return polys
        .map((poly) => poly.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" "))
        .join(" ");
}

// Nokta - doğru parçası mesafesi (ekran birimi)
function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(Math.max(((px - ax) * dx + (py - ay) * dy) / len2, 0), 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hits(stroke: Stroke, p: Pt, W: number, H: number) {
    const r = ERASER_R * W + (stroke.width * W) / 2;
    const px = p.x * W;
    const py = p.y * H;

    // Blur dolu bir alandır: içine dokunmak da silsin
    if (stroke.kind === "blur" && stroke.points.length >= 2) {
        const a = stroke.points[0];
        const b = stroke.points[stroke.points.length - 1];
        const x0 = Math.min(a.x, b.x) * W;
        const x1 = Math.max(a.x, b.x) * W;
        const y0 = Math.min(a.y, b.y) * H;
        const y1 = Math.max(a.y, b.y) * H;
        return px >= x0 - r && px <= x1 + r && py >= y0 - r && py <= y1 + r;
    }

    for (const poly of polylines(stroke, W, H)) {
        for (let i = 1; i < poly.length; i++) {
            if (distToSeg(px, py, poly[i - 1][0], poly[i - 1][1], poly[i][0], poly[i][1]) <= r) return true;
        }
    }
    return false;
}

type Props = {
    boxW: number;
    boxH: number;
    imageUri: string; // blur bölgeleri için arka plandaki görsel
    strokes: Stroke[];
    active: boolean; // sadece çizim modunda dokunmayı al
    tool: DrawTool;
    color: string;
    width: number;
    onStrokeEnd: (stroke: Stroke) => void;
    onErase: (ids: number[]) => void;
};

export default function DrawLayer(props: Props) {
    const { boxW, boxH, strokes, active, imageUri } = props;

    const propsRef = useRef(props);
    propsRef.current = props;

    const [live, setLive] = useState<Stroke | null>(null);
    const liveRef = useRef<Stroke | null>(null);

    // Silgi sürüklenirken silinecek çizgileri anında gizle, bırakınca tek seferde uygula
    const [ghost, setGhost] = useState<number[]>([]);
    const ghostRef = useRef<number[]>([]);

    const startRef = useRef<Pt>({ x: 0, y: 0 });

    const norm = (x: number, y: number): Pt => ({
        x: clamp01(x / propsRef.current.boxW),
        y: clamp01(y / propsRef.current.boxH),
    });

    const eraseAt = (p: Pt) => {
        const { strokes: all, boxW: W, boxH: H } = propsRef.current;
        let changed = false;
        for (const s of all) {
            if (ghostRef.current.includes(s.id)) continue;
            if (hits(s, p, W, H)) {
                ghostRef.current = [...ghostRef.current, s.id];
                changed = true;
            }
        }
        if (changed) setGhost(ghostRef.current);
    };

    const begin = (x: number, y: number) => {
        const p = norm(x, y);
        const { tool } = propsRef.current;
        if (tool === "eraser") {
            ghostRef.current = [];
            setGhost([]);
            eraseAt(p);
        } else {
            const isShape = tool !== "pen";
            const s: Stroke = {
                id: ++seq,
                kind: isShape ? (tool as ShapeKind) : "free",
                color: propsRef.current.color,
                width: propsRef.current.width,
                points: isShape ? [p, p] : [p],
            };
            liveRef.current = s;
            setLive(s);
        }
    };

    const move = (x: number, y: number) => {
        const p = norm(x, y);
        if (propsRef.current.tool === "eraser") {
            eraseAt(p);
        } else if (liveRef.current) {
            const cur = liveRef.current;
            const points = cur.kind === "free" ? [...cur.points, p] : [cur.points[0], p];
            const s = { ...cur, points };
            liveRef.current = s;
            setLive(s);
        }
    };

    const end = () => {
        if (propsRef.current.tool === "eraser") {
            const ids = ghostRef.current;
            ghostRef.current = [];
            setGhost([]);
            if (ids.length) propsRef.current.onErase(ids);
        } else {
            const s = liveRef.current;
            liveRef.current = null;
            setLive(null);
            if (!s) return;

            if (s.kind !== "free") {
                const { boxW: W, boxH: H } = propsRef.current;
                const a = s.points[0];
                const b = s.points[s.points.length - 1];
                if (Math.hypot((b.x - a.x) * W, (b.y - a.y) * H) < MIN_SHAPE_PX) return;
            }
            propsRef.current.onStrokeEnd(s);
        }
    };

    const responder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => propsRef.current.active,
            onMoveShouldSetPanResponder: () => propsRef.current.active,
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: (e) => {
                startRef.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
                begin(startRef.current.x, startRef.current.y);
            },
            onPanResponderMove: (_, g) => move(startRef.current.x + g.dx, startRef.current.y + g.dy),
            onPanResponderRelease: end,
            onPanResponderTerminate: end,
        })
    ).current;

    const visible = strokes.filter((s) => !ghost.includes(s.id));
    const all = live ? [...visible, live] : visible;

    // Kesinleşmiş blur'lar gerçek (bulanık) görsel parçası olarak çizilir ki view-shot ile dışa aktarılsın.
    // Sürüklerken sadece kesikli çerçeve gösterilir.
    const blurs = visible.filter((s) => s.kind === "blur");
    const vectors = all.filter((s) => s.kind !== "blur" || s === live);

    return (
        <View
            style={{ position: "absolute", left: 0, top: 0, width: boxW, height: boxH }}
            pointerEvents={active ? "auto" : "none"}
            {...responder.panHandlers}
        >
            {blurs.map((s) => {
                const a = s.points[0];
                const b = s.points[s.points.length - 1];
                const x = Math.min(a.x, b.x) * boxW;
                const y = Math.min(a.y, b.y) * boxH;
                const w = Math.abs(b.x - a.x) * boxW;
                const h = Math.abs(b.y - a.y) * boxH;
                return (
                    <View
                        key={s.id}
                        pointerEvents="none"
                        style={{ position: "absolute", left: x, top: y, width: w, height: h, overflow: "hidden" }}
                    >
                        <Image
                            source={{ uri: imageUri }}
                            blurRadius={Math.max(1, Math.round(s.width * boxW * BLUR_FACTOR))}
                            resizeMode="stretch"
                            style={{ position: "absolute", left: -x, top: -y, width: boxW, height: boxH }}
                        />
                    </View>
                );
            })}

            <Svg width={boxW} height={boxH} pointerEvents="none">
                {vectors.map((s) =>
                    s.kind === "blur" ? (
                        <Path
                            key={s.id}
                            d={toPath(polylines(s, boxW, boxH))}
                            stroke="#FFFFFF"
                            strokeWidth={1.5}
                            strokeDasharray="6 4"
                            fill="rgba(255,255,255,0.18)"
                        />
                    ) : (
                        <Path
                            key={s.id}
                            d={toPath(polylines(s, boxW, boxH))}
                            stroke={s.color}
                            strokeWidth={s.width * boxW}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                        />
                    )
                )}
            </Svg>
        </View>
    );
}