#!/bin/sh
set -eu
cd "$(dirname "$0")/../lab"
export RI_ENCRYPTION_KEYTAR=false RI_ENCRYPTION_KEY="$(cat encryption.key)" RI_ACCEPT_TERMS_AND_CONDITIONS=true HOME="$PWD/home" RI_APP_FOLDER_ABSOLUTE_PATH="$PWD/ri-safe" RI_APP_HOST=127.0.0.1 RI_MIGRATE_OLD_FOLDERS=false RI_STATICS_AUTO_UPDATE=false RI_ANALYTICS_START_EVENTS=false RI_REDIS_HOST=127.0.0.1 RI_REDIS_PORT=36581 RI_REDIS_ALIAS=fixture
exec sandbox-exec -f network.sb "volume/Redis Insight.app/Contents/MacOS/Redis Insight" --user-data-dir="$PWD/electron-safe" --remote-debugging-port=36583 --disable-background-networking --use-mock-keychain --password-store=basic --no-first-run --no-sandbox
