const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

if (!config.resolver.assetExts.includes('zip')) {
  config.resolver.assetExts.push('zip');
}
// Street Trees サンプルのデータ（tokyo-trees.bin、android/ios/web と同じバイト列）。
if (!config.resolver.assetExts.includes('bin')) {
  config.resolver.assetExts.push('bin');
}

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
config.resolver.extraNodeModules = {
  react: path.resolve(projectRoot, 'node_modules/react'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
};

module.exports = config;
