const { withXcodeProject } = require('expo/config-plugins');

const PHASE_NAME = '[Offload] Strip dev client keys from the release Info.plist';

/**
 * The dev client adds two local network keys to Info.plist, so that debug
 * builds can find the dev server: a Bonjour service and a usage description
 * that names "Expo Dev Launcher". It also adds a build step that removes them
 * from release builds, but that step does not say it depends on Info.plist, so
 * Xcode may run it before the final file is written. The keys then ship.
 *
 * This step does the same removal and declares the built Info.plist as its
 * input, which makes Xcode run it after the file is written and before signing.
 */
const SCRIPT = `case " $SWIFT_ACTIVE_COMPILATION_CONDITIONS " in
  *" DEBUG "*) exit 0 ;;
esac

PLIST="\${TARGET_BUILD_DIR}/\${INFOPLIST_PATH}"
BUDDY=/usr/libexec/PlistBuddy
[ -f "$PLIST" ] || exit 0

# Offload declares no Bonjour services of its own, so drop the list once only the dev client's is in it.
if "$BUDDY" -c "Print :NSBonjourServices" "$PLIST" >/dev/null 2>&1; then
  OTHERS=$("$BUDDY" -c "Print :NSBonjourServices" "$PLIST" | grep "^    " | grep -v "_expo._tcp" | wc -l | tr -d ' ')
  if [ "$OTHERS" = "0" ]; then
    "$BUDDY" -c "Delete :NSBonjourServices" "$PLIST"
  fi
fi

# Only the dev client's own wording is removed. A description written for the app would stay.
if "$BUDDY" -c "Print :NSLocalNetworkUsageDescription" "$PLIST" 2>/dev/null | grep -q "Expo Dev Launcher"; then
  "$BUDDY" -c "Delete :NSLocalNetworkUsageDescription" "$PLIST"
fi
`;

module.exports = function withReleaseInfoPlistCleanup(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const target = project.getFirstTarget().uuid;
    const phases = project.pbxNativeTargetSection()[target]?.buildPhases ?? [];
    if (phases.some((phase) => phase.comment === PHASE_NAME)) return config;

    project.addBuildPhase([], 'PBXShellScriptBuildPhase', PHASE_NAME, target, {
      shellPath: '/bin/sh',
      shellScript: SCRIPT,
      inputPaths: ['"$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)"'],
    });
    return config;
  });
};
