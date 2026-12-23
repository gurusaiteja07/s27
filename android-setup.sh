#!/usr/bin/env bash
# ============================================================
# android-setup.sh — installs everything needed to build
# Spring2027-Tracker.apk from this repository (Linux x64).
#
# Installs under $HOME:  jdk/  android-sdk/  gradle-8.7/
# Usage:  bash android-setup.sh   then follow the build steps
# printed at the end.
# ============================================================
set -euo pipefail

GRADLE_VER="8.7"
SDK_ROOT="$HOME/android-sdk"

echo "== 1/4 JDK (Temurin 21 — needs jlink; a plain JRE is not enough) =="
if ! ls -d "$HOME"/jdk/jdk-21* >/dev/null 2>&1; then
  mkdir -p "$HOME/jdk"
  curl -L "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse" \
       -o /tmp/jdk21.tar.gz
  tar -xzf /tmp/jdk21.tar.gz -C "$HOME/jdk"
  rm -f /tmp/jdk21.tar.gz
fi
export JAVA_HOME
JAVA_HOME=$(echo "$HOME"/jdk/jdk-21*)
export PATH="$JAVA_HOME/bin:$PATH"
java -version

echo "== 2/4 Android SDK (platform-34 + build-tools 34) =="
if [ ! -x "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" ]; then
  mkdir -p "$SDK_ROOT/cmdline-tools"
  curl -L https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip \
       -o /tmp/cmdtools.zip
  unzip -qo /tmp/cmdtools.zip -d "$SDK_ROOT/cmdline-tools"
  rm -rf "$SDK_ROOT/cmdline-tools/latest"
  mv "$SDK_ROOT/cmdline-tools/cmdline-tools" "$SDK_ROOT/cmdline-tools/latest"
  rm -f /tmp/cmdtools.zip
fi
yes | "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_ROOT" --licenses >/dev/null
"$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_ROOT" \
  "platform-tools" "platforms;android-34" "build-tools;34.0.0" >/dev/null

echo "== 3/4 Gradle ${GRADLE_VER} =="
if [ ! -x "$HOME/gradle-${GRADLE_VER}/bin/gradle" ]; then
  curl -L "https://services.gradle.org/distributions/gradle-${GRADLE_VER}-bin.zip" -o /tmp/gradle.zip
  unzip -qo /tmp/gradle.zip -d "$HOME"
  rm -f /tmp/gradle.zip
fi

echo "== 4/4 wire up the project =="
REPO_DIR=$(cd "$(dirname "$0")" && pwd)
echo "sdk.dir=$SDK_ROOT" > "$REPO_DIR/android/local.properties"

echo
echo "SETUP_COMPLETE"
echo "Build the APK:"
echo "  export JAVA_HOME=\$(echo \$HOME/jdk/jdk-21*)"
echo "  export PATH=\"\$JAVA_HOME/bin:\$PATH\""
echo "  $HOME/gradle-${GRADLE_VER}/bin/gradle -p \"$REPO_DIR/android\" assembleDebug --no-daemon"
echo "  → android/app/build/outputs/apk/debug/app-debug.apk"
echo
echo "Serve the PWA locally:"
echo "  cd \"$REPO_DIR/iit-kgp-tracker\" && python3 -m http.server 8000"
