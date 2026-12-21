#!/usr/bin/env bash
# Installs the hecaton command, which opens Hecaton on a folder as `code .`
# opens VS Code (#303). scripts/install-mac.sh runs it after each install.
#
#   scripts/install-command.sh <app>   install the command for the Hecaton.app at <app>
#
# It goes in ~/.local/bin. It replaces only a hecaton that it installed itself,
# and leaves any other alone.
#
# To try the script without touching the real command, set:
#   HECATON_BIN_DIR   where the command goes (default: ~/.local/bin)

set -euo pipefail

# The line that marks a command this script installed.
MARK="# Installed by Hecaton's scripts/install-command.sh, which replaces it."

fail() {
  printf 'install-command: %s\n' "$*" >&2
  exit 1
}

[ $# -eq 1 ] || fail "usage: scripts/install-command.sh <path to Hecaton.app>"
app="$1"
bin_dir="${HECATON_BIN_DIR:-$HOME/.local/bin}"
command_file="$bin_dir/hecaton"

if [ -e "$command_file" ] || [ -L "$command_file" ]; then
  grep -qxF "$MARK" "$command_file" 2>/dev/null ||
    fail "$command_file is not one this script installed, so it is left alone. Remove it and run this again to install the hecaton command."
fi

mkdir -p "$bin_dir"
incoming="$bin_dir/.hecaton.incoming"
cat >"$incoming" <<EOF
#!/bin/bash
# hecaton: opens Hecaton, on a folder if one is given (#303).
#
#   hecaton            open Hecaton
#   hecaton .          open it on this folder
#   hecaton <folder>   open it on that folder: its project is selected, or it is added as one
#
$MARK
set -euo pipefail
app=$(printf '%q' "$app")
EOF
cat >>"$incoming" <<'EOF'

case $# in
  0) exec open -a "$app" ;;
  1) ;;
  *)
    printf 'usage: hecaton [folder]\n' >&2
    exit 2
    ;;
esac
case "$1" in
  -h | --help)
    printf 'usage: hecaton [folder]\n'
    exit 0
    ;;
  /*) folder="$1" ;;
  *) folder="$PWD/$1" ;;
esac
# A new Hecaton, which hands the folder to the one already open and quits, or
# opens it itself once its projects are loaded. Started by open, it is not tied
# to this terminal.
exec open -n -a "$app" --args "$folder"
EOF
chmod 755 "$incoming"
mv "$incoming" "$command_file"

printf 'Installed the hecaton command in %s.\n' "$command_file"
case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *) printf 'Add %s to your PATH to run it as hecaton.\n' "$bin_dir" ;;
esac
