#!/bin/sh
set -eu
# Usage: sh mac/build.sh [trusted studio player template]
root=$(CDPATH='' cd "$(dirname "$0")/.." && pwd)
page=${1:-"$root/dist/Macintosh-Live.html"}
case "$page" in
    /*) ;;
    *) page="$PWD/$page" ;;
esac
cd "$root"
out="$root/mac/build"
# Standalone checks leave any package currently served by Vite untouched.
if [ "${MCS_CHECK_ONLY:-}" = 1 ]; then out="$out/standalone-check"; fi
name=Macintosh-Studio.saver
bundle="$out/$name"
bin="$bundle/Contents/MacOS"
resources="$bundle/Contents/Resources"
mkdir -p "$bin" "$resources" "$out/modules"
cp mac/Info.plist "$bundle/Contents/Info.plist"
/usr/bin/plutil -lint "$bundle/Contents/Info.plist"
node "$root/mac/bundle.mjs" "$page" "$resources"

xcrun clang -arch arm64 -arch x86_64 -fobjc-arc -fmodules-cache-path="$out/modules" \
    -mmacosx-version-min=13.0 -fvisibility=hidden -Os -Wall -Wextra -bundle \
    mac/Studio.m mac/Artwork.m mac/Library.m -framework Cocoa -framework ScreenSaver \
    -framework UniformTypeIdentifiers -framework WebKit -framework JavaScriptCore \
    -o "$bin/MacintoshStudio"
xcrun lipo -archs "$bin/MacintoshStudio"
/usr/bin/codesign --force --sign - --timestamp=none "$bundle"
/usr/bin/codesign --verify --strict --all-architectures --verbose=2 "$bundle"

# Smoke-test the principal class and artwork import without starting any UI.
xcrun clang -fobjc-arc -fmodules-cache-path="$out/modules" -Wall -Wextra \
    mac/ValidateBundle.m -framework Cocoa -framework ScreenSaver -o "$out/ValidateBundle"
"$out/ValidateBundle" "$bundle" "$page"
# Archive only the signed contents and POSIX executable permissions.
(cd "$out" && /usr/bin/zip -q -r -X - "$name") > "$bundle.zip"
/usr/bin/unzip -tq "$bundle.zip"
printf '%s\n' "$bundle" "$bundle.zip"
