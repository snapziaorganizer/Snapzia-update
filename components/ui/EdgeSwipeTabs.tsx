import React, { useMemo, useRef } from "react";
import { Dimensions, PanResponder, View, type ViewStyle } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useAppSettings } from "../../store/appSettings";

type Props = {
    children: React.ReactNode;
    style?: ViewStyle;

    edgePercent?: number; // default 0.08 => %8
    edgeMinDx?: number; // default 45
    fullMinDx?: number; // default 110
    directionRatio?: number; // default 1.6

    debug?: boolean;
};

const TAB_ORDER = ["/", "/folders", "/favorites", "/settings"] as const;

function normalizePath(pathname: string) {
    if (pathname === "/index") return "/";
    if (pathname.endsWith("/index")) return pathname.replace(/\/index$/, "") || "/";
    if (pathname === "") return "/";
    return pathname;
}

export default function EdgeSwipeTabs({
    children,
    style,
    edgePercent = 0.08,
    edgeMinDx = 45,
    fullMinDx = 110,
    directionRatio = 1.6,
    debug = false,
}: Props) {
    const router = useRouter();
    const pathnameRaw = usePathname();
    const pathname = normalizePath(pathnameRaw);

    const { settings } = useAppSettings();
    const enabled = settings.swipeTabsEnabled !== false;

    const currentIndex = useMemo(() => {
        const idx = TAB_ORDER.indexOf(pathname as any);
        return idx >= 0 ? idx : 0;
    }, [pathname]);

    const startedOnLeftRef = useRef(false);
    const startedOnRightRef = useRef(false);
    const didNavigateRef = useRef(false);

    const panResponder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => {
                    didNavigateRef.current = false;
                    return false;
                },

                onMoveShouldSetPanResponder: (evt, g) => {
                    const w = Dimensions.get("window").width;
                    const edgeW = w * edgePercent;

                    const pageX = evt.nativeEvent.pageX ?? 0;
                    const locationX = evt.nativeEvent.locationX ?? pageX;
                    const x = pageX || locationX;

                    startedOnLeftRef.current = x <= edgeW;
                    startedOnRightRef.current = x >= w - edgeW;

                    const absDx = Math.abs(g.dx);
                    const absDy = Math.abs(g.dy);

                    const horizontalIntent = absDx > 10 && absDx > absDy * directionRatio;

                    const strongEnough =
                        startedOnLeftRef.current || startedOnRightRef.current ? absDx >= 12 : absDx >= 35;

                    const should = horizontalIntent && strongEnough;

                   

                    return should;
                },

                onPanResponderRelease: (_evt, g) => {
                    if (didNavigateRef.current) return;

                    const absDx = Math.abs(g.dx);
                    const absDy = Math.abs(g.dy);

                    const horizontalIntent = absDx > absDy * directionRatio;

                   

                    if (!horizontalIntent) return;

                    const startedAtEdge = startedOnLeftRef.current || startedOnRightRef.current;
                    const minDx = startedAtEdge ? edgeMinDx : fullMinDx;

                    if (absDx < minDx) return;

                    // Right swipe => prev
                    if (g.dx > 0) {
                        const prev = Math.max(0, currentIndex - 1);
                        if (prev !== currentIndex) {
                            didNavigateRef.current = true;
                            router.push(TAB_ORDER[prev]);
                        }
                        return;
                    }

                    // Left swipe => next
                    if (g.dx < 0) {
                        const next = Math.min(TAB_ORDER.length - 1, currentIndex + 1);
                        if (next !== currentIndex) {
                            didNavigateRef.current = true;
                            router.push(TAB_ORDER[next]);
                        }
                    }
                },
            }),
        [currentIndex, debug, directionRatio, edgeMinDx, edgePercent, fullMinDx, pathname, router]
    );

    return (
        <View style={[{ flex: 1 }, style]} {...(enabled ? panResponder.panHandlers : {})}>
            {children}
        </View>
    );
}