import AsyncStorage from "@react-native-async-storage/async-storage";
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationTheme } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Appearance, useColorScheme } from "react-native";
import { setDarkTheme } from "./theme";

export type ThemePreference = "system" | "light" | "dark";

const KEY = "@settings:theme";

type Value = {
    preference: ThemePreference;
    setPreference: (value: ThemePreference) => void;
    dark: boolean;
};

const ThemeContext = createContext<Value>({ preference: "system", setPreference: () => {}, dark: false });

const darkNavigation = {
    ...DarkTheme,
    colors: { ...DarkTheme.colors, background: "#17191e", card: "#17191e", border: "#2c3039" },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [preference, setState] = useState<ThemePreference>("system");
    const system = useColorScheme();
    const dark = preference === "system" ? system === "dark" : preference === "dark";
    setDarkTheme(dark);

    // Sistem pencereleri (uyari, tarih secici) de ayni temayi kullansin
    const apply = (value: ThemePreference) => {
        setState(value);
        Appearance.setColorScheme(value === "system" ? null : value);
    };

    useEffect(() => {
        AsyncStorage.getItem(KEY)
            .then((v) => {
                if (v === "light" || v === "dark") apply(v);
            })
            .catch(() => {});
    }, []);

    const setPreference = (value: ThemePreference) => {
        apply(value);
        void AsyncStorage.setItem(KEY, value);
    };

    return (
        <ThemeContext.Provider value={{ preference, setPreference, dark }}>
            <NavigationTheme value={dark ? darkNavigation : DefaultTheme}>
                <StatusBar style={dark ? "light" : "dark"} />
                {children}
            </NavigationTheme>
        </ThemeContext.Provider>
    );
}

export const useTheme = () => useContext(ThemeContext);
