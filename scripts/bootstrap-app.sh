#!/usr/bin/env bash

set -euo pipefail

readonly APP_DIR="app"
readonly APP_REMOTE="https://github.com/trusovn/prep-playground.git"
readonly APP_COMMIT="eddba10d95c92334d7bac9a7df00d2b75da64ea5"

if [[ ! -e "$APP_DIR" ]]; then
    git clone --no-checkout "$APP_REMOTE" "$APP_DIR"
    git -C "$APP_DIR" checkout --detach "$APP_COMMIT"
elif [[ ! -d "$APP_DIR/.git" ]]; then
    echo "error: $APP_DIR exists but is not a Git checkout" >&2
    exit 1
fi

actual_remote=$(git -C "$APP_DIR" remote get-url origin)
if [[ "$actual_remote" != "$APP_REMOTE" ]]; then
    echo "error: $APP_DIR origin is $actual_remote; expected $APP_REMOTE" >&2
    exit 1
fi

actual_commit=$(git -C "$APP_DIR" rev-parse HEAD)
if [[ "$actual_commit" != "$APP_COMMIT" ]]; then
    echo "error: $APP_DIR is at $actual_commit; expected $APP_COMMIT" >&2
    exit 1
fi

echo "app checkout is pinned at $APP_COMMIT"
