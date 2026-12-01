import React, { createContext, useContext, useMemo, useRef, useState } from "react";
import { warningHaptic } from "../utils/haptics";

type UndoPayload = {
    message: string;
    durationMs?: number;
    onUndo: () => void;
};

type UndoContextValue = {
    showUndo: (payload: UndoPayload) => void;
    hideUndo: () => void;
    visible: boolean;
    message: string;
    durationMs: number;
    undo: () => void;
};

const UndoContext = createContext<UndoContextValue | null>(null);

export function UndoProvider({ children }: { children: React.ReactNode }) {
    const [visible, setVisible] = useState(false);
    const [message, setMessage] = useState("");
    const [durationMs, setDurationMs] = useState(4500);

    const onUndoRef = useRef<null | (() => void)>(null);

    const showUndo = (payload: UndoPayload) => {
        warningHaptic(); // silme geri bildirimi
        onUndoRef.current = payload.onUndo;
        setMessage(payload.message);
        setDurationMs(payload.durationMs ?? 4500);
        setVisible(true);
    };

    const hideUndo = () => {
        setVisible(false);
        onUndoRef.current = null;
    };

    const undo = () => {
        const fn = onUndoRef.current;
        if (fn) fn();
        hideUndo();
    };

    const value = useMemo(
        () => ({
            showUndo,
            hideUndo,
            visible,
            message,
            durationMs,
            undo,
        }),
        [visible, message, durationMs]
    );

    return <UndoContext.Provider value={value}>{children}</UndoContext.Provider>;
}

export function useUndo() {
    const ctx = useContext(UndoContext);
    if (!ctx) throw new Error("useUndo must be used within UndoProvider");
    return ctx;
}