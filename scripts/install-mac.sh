#!/usr/bin/env bash
# Builds Hecaton from the latest main on GitHub and installs it in /Applications.
#
#   scripts/install-mac.sh            build the latest main and install it
#   scripts/install-mac.sh --force    build and install even if that commit is already installed
#   scripts/install-mac.sh --no-open  do not open Hecaton again afterwards
#
# The build happens in a copy of the repo that belongs to this script (in
# ~/Library/Caches/hecaton-build), so it never touches a checkout that you or
# an agent is working in. It is safe to run while pairs are working.
#
# If Hecaton is open, it is closed for the swap and opened again afterwards
# (unless --no-open is given).
# Its sessions keep running in the meantime.
#
# It also installs the hecaton command in ~/.local/bin, with
# scripts/install-command.sh: `hecaton .` opens Hecaton on the current folder.
#
# To try the script without touching the real app, set:
#   HECATON_INSTALL_DIR   where Hecaton.app goes (default: /Applications)
#   HECATON_BUILD_DIR     where the build copy lives
#   HECATON_BIN_DIR       where the hecaton command goes (default: ~/.local/bin)

set -euo pipefail

BUNDLE_ID="io.fredsoe.hecaton"

say() { printf '%s\n' "$*"; }
fail() {
  printf 'install-mac: %s\n' "$*" >&2
  exit 1
}

# The hecaton command, for the app at $app. A hecaton this script did not
# install is left alone, and the install goes on without it.
install_command() {
  "$repo_root/scripts/install-command.sh" "$app" || true
}

usage() {
  # The comment block at the top of this file, without the "# ".
  awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "${BASH_SOURCE[0]}"
}

force=false
reopen=true
for arg in "$@"; do
  case "$arg" in
    --force) force=true ;;
    --no-open) reopen=false ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) fail "unknown option: $arg (see --help)" ;;
  esac
done

[ "$(uname -s)" = "Darwin" ] || fail "this script is for macOS."
command -v git >/dev/null || fail "git was not found."
command -v npm >/dev/null || fail "npm was not found. Install Node (the version is in .tool-versions)."

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
install_dir="${HECATON_INSTALL_DIR:-/Applications}"
build_dir="${HECATON_BUILD_DIR:-$HOME/Library/Caches/hecaton-build}"
src="$build_dir/src"
stamp="$build_dir/installed"
app="$install_dir/Hecaton.app"

[ -d "$install_dir" ] || fail "$install_dir does not exist."

# 1. Get the latest main into the build copy.
remote="$(git -C "$repo_root" remote get-url origin)"
mkdir -p "$build_dir"
if [ ! -d "$src/.git" ]; then
  say "Creating the build copy in $src"
  git clone --quiet "$remote" "$src"
fi
git -C "$src" remote set-url origin "$remote"
git -C "$src" fetch --quiet --prune origin
# The build copy is this script's own, so anything left in it can go.
git -C "$src" checkout --quiet --force --detach origin/main
commit="$(git -C "$src" rev-parse HEAD)"
say "Latest main: $(git -C "$src" log -1 --format='%h %s')"

# 2. Stop here if that commit is already installed.
if [ "$force" = false ] && [ -d "$app" ] && [ -f "$stamp" ] &&
  [ "$(cat "$stamp")" = "$commit $app" ]; then
  say "Already installed. Nothing to do (use --force to build it again)."
  install_command
  exit 0
fi

# 3. Build.
say "Building with Node $(cd "$src" && node --version) ..."
rm -rf "$src/dist"
(cd "$src" && npm ci --no-audit --no-fund && npm run package)

case "$(uname -m)" in
  arm64) built="$src/dist/mac-arm64/Hecaton.app" ;;
  *) built="$src/dist/mac/Hecaton.app" ;;
esac
[ -d "$built" ] || fail "the build did not produce $built"

# 4. Close the installed copy if it is open. Only the app itself counts: the
#    report command runs the same binary, and must not be mistaken for it.
running_pid() {
  local pid
  pid="$(lsappinfo info -only pid -app "$BUNDLE_ID" 2>/dev/null | tr -cd '0-9')"
  [ -n "$pid" ] || return 0
  # Leave another copy alone, such as the real one when HECATON_INSTALL_DIR is set.
  if [ "$(ps -o comm= -p "$pid" 2>/dev/null)" = "$app/Contents/MacOS/Hecaton" ]; then
    printf '%s' "$pid"
  fi
}

was_running=false
pid="$(running_pid)"
if [ -n "$pid" ]; then
  was_running=true
  say "Closing Hecaton (its sessions keep running) ..."
  kill -TERM "$pid" 2>/dev/null || true
  for _ in $(seq 1 100); do
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.2
  done
  kill -0 "$pid" 2>/dev/null && fail "Hecaton did not close. Quit it and run this again."
fi

# 5. Swap the app in. The copy is made first, so the app is only missing for
#    the moment between the two renames.
incoming="$install_dir/.Hecaton.app.incoming"
previous="$install_dir/.Hecaton.app.previous"
rm -rf "$incoming" "$previous"
ditto "$built" "$incoming"
if [ -e "$app" ]; then mv "$app" "$previous"; fi
mv "$incoming" "$app"
rm -rf "$previous"
printf '%s' "$commit $app" >"$stamp"

say "Installed $app ($(git -C "$src" log -1 --format='%h'))."
install_command
if [ "$was_running" = true ] && [ "$reopen" = true ]; then
  open "$app"
  say "Opened Hecaton again."
fi
