#!/bin/sh
# A fake login shell for tests. Link it as zsh, bash or fish. Like a real
# shell's config, it adds a folder to PATH (/fake/<name>/bin) and greets the
# user on stdout, then runs the command it was given with -c.
#
# FAKE_SHELL_ARGS_FILE: write the arguments here, one per line.
# FAKE_SHELL_MODE: "exit" fails, "hang" never returns, "silent" prints nothing,
# "fail-after" runs the command, then exits non-zero like a config whose last
# line fails.

name=$(basename "$0")
if [ -n "$FAKE_SHELL_ARGS_FILE" ]; then printf '%s\n' "$@" > "$FAKE_SHELL_ARGS_FILE"; fi

case "$FAKE_SHELL_MODE" in
  exit) echo "fake $name: broken config" >&2; exit 3 ;;
  hang) exec sleep 60 ;;
  silent) exit 0 ;;
esac

if [ "$1" != "-l" ] || [ "$2" != "-i" ] || [ "$3" != "-c" ]; then
  echo "fake $name: unexpected arguments: $*" >&2
  exit 2
fi

echo "Welcome to fake $name"
PATH="/fake/$name/bin:$PATH"
FAKE_SHELL_NAME="$name"
export PATH FAKE_SHELL_NAME
if [ "$FAKE_SHELL_MODE" = "fail-after" ]; then
  /bin/sh -c "$4"
  exit 4
fi
exec /bin/sh -c "$4"
