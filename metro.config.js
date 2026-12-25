const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The Anthropic SDK's ES module build has an import cycle that Metro evaluates
// before one of its constants is initialized, which crashes the bundle on load.
// Its CommonJS build is the same code without that hazard, so resolve the
// package through the "require" condition.
const COMMONJS_ONLY = /^@anthropic-ai\/sdk(\/|$)/;
const upstreamResolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = upstreamResolve ?? context.resolveRequest;
  if (COMMONJS_ONLY.test(moduleName)) {
    return resolve({ ...context, isESMImport: false }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
