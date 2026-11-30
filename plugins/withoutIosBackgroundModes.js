// iOS'ta arka plan taramasi kullanilmiyor; expo-background-fetch'in ekledigi modu kaldirir.
const { withInfoPlist } = require("expo/config-plugins");

module.exports = (config) =>
    withInfoPlist(config, (c) => {
        delete c.modResults.UIBackgroundModes;
        return c;
    });
