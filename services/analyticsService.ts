import { Platform } from 'react-native';

const isExpoGo = typeof __DEV__ !== 'undefined' && !Platform.select({
    native: () => {
        try {
            require('@react-native-firebase/analytics');
            return true;
        } catch {
            return false;
        }
    },
    default: () => false,
})();

export const logEvent = async (name: string, params?: Record<string, any>) => {
    try {
        const analytics = require('@react-native-firebase/analytics').default;
        await analytics().logEvent(name, params);
    } catch (e) {
        if (__DEV__) console.log('[Analytics]', name, params);
    }
};

export const logScreenView = async (screenName: string) => {
    try {
        const analytics = require('@react-native-firebase/analytics').default;
        await analytics().logScreenView({
            screen_name: screenName,
            screen_class: screenName,
        });
    } catch (e) {
        if (__DEV__) console.log('[Analytics] Screen:', screenName);
    }
};