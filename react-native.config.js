// iOS'ta ML Kit surum cakismasi: bu iki paket yalniz iOS'ta baglanmaz.
module.exports = {
    dependencies: {
        "@react-native-ml-kit/translate-text": { platforms: { ios: null } },
        "@react-native-ml-kit/identify-languages": { platforms: { ios: null } },
    },
};
