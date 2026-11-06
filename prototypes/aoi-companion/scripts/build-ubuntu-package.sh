#!/usr/bin/env bash
# Build on Ubuntu amd64 with npm, dpkg-deb, the compiled host and vision assets.
set -euo pipefail
plugin=$(cd -- "$(dirname -- "$0")/.." && pwd)
output=$(realpath -m -- "${1:?Pass an output .deb path}")
cache=$(realpath -m -- "${2:-$plugin/.runtime/ubuntu-package}")
version=$(node -p "require(process.argv[1]).version" "$plugin/package.json")
[[ $(dpkg --print-architecture) == amd64 && -f "$plugin/vision-assets/asset-manifest.json" ]]
mkdir -p "$cache" "$(dirname -- "$output")"
stage=$(mktemp -d "$cache/stage.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
if [[ $(node --version) == v24.22.1 ]] && command -v pnpm >/dev/null && [[ $(pnpm --version) == 11.28.5 ]]; then
  node_bin=$(realpath "$(command -v node)")
  pnpm_package=$(dirname "$(dirname "$(realpath "$(command -v pnpm)")")")
else
  npm install --prefix "$cache/bootstrap" --no-audit --no-fund --save-exact node-linux-x64@24.22.1 pnpm@11.28.5
  node_bin="$cache/bootstrap/node_modules/node-linux-x64/bin/node"
  pnpm_package="$cache/bootstrap/node_modules/pnpm"
fi
if [[ ! -f "$cache/pinned-harness/REVISION" ]]; then
  python3 "$plugin/scripts/stage-harness.py" "${SAGE_HARNESS_SOURCE:?Supply the built official Harness checkout}" "$cache/pinned-harness.new"
  mv -- "$cache/pinned-harness.new" "$cache/pinned-harness"
fi
[[ $(cat "$cache/pinned-harness/REVISION") == 22ddee3792402c3e70ec5f86a63c3e3e895a2f60 ]]
root="$stage/opt/sage-companion"
mkdir -p "$root"/{bin,harness,plugin} "$stage/DEBIAN"
cp -a "$cache/pinned-harness/." "$root/harness/"
install -m755 "$node_bin" "$root/bin/node"
cp -a "$pnpm_package" "$root/pnpm"
ln -s ../pnpm/bin/pnpm.mjs "$root/bin/pnpm"
pack=$(cd "$plugin" && npm pack --ignore-scripts --silent --pack-destination "$stage")
tar -xzf "$stage/$pack" -C "$root/plugin" --strip-components=1
rm -- "$stage/$pack"
install -m755 "$plugin/linux/desktop/launcher.py" "$root/launcher.py"
install -Dm644 "$plugin/linux/desktop/sage-companion.desktop" "$stage/usr/share/applications/sage-companion.desktop"
install -Dm644 "$plugin/icon.svg" "$stage/usr/share/icons/hicolor/scalable/apps/sage-companion.svg"
cat > "$stage/DEBIAN/control" <<META
Package: sage-companion
Version: $version
Architecture: amd64
Maintainer: SAGE project
Depends: libc6 (>= 2.38), libstdc++6, python3, python3-gi, python3-gi-cairo, gir1.2-gtk-3.0, pulseaudio-utils, xdg-utils, ca-certificates
Description: SAGE task guidance for an Ubuntu desktop with Google Chrome
 Includes the official DeepSeek Harness runtime and a private per-user launcher.
META
chmod -R u+rwX,go+rX "$stage"
chmod 0755 "$stage" "$stage/DEBIAN"
dpkg-deb --root-owner-group -Zzstd -z6 --build "$stage" "$output.tmp"
mv -f -- "$output.tmp" "$output"
