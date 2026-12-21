const config = require("expo/metro-config").getDefaultConfig(__dirname);
config.watchFolders = [require("path").resolve(__dirname, "../shared")];
config.resolver.nodeModulesPaths = [__dirname + "/node_modules"];
module.exports = config;
