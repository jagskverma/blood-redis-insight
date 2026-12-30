#!/bin/sh
set -eu
cd "$(dirname "$0")/../lab"
if lsof -nP -iTCP:5530 -iTCP:36581-36584 -sTCP:LISTEN; then echo "Lab ports busy" >&2; exit 1; fi
redis-7.2.7/src/redis-server --bind 127.0.0.1 --port 36581 --save '' --appendonly no --dir "$PWD/home" --dbfilename lab-only.rdb --loglevel warning &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$pid"
info=$(redis-7.2.7/src/redis-cli -p 36581 INFO SERVER | tr -d '\r')
echo "$info" | grep -qx "process_id:$pid"
echo "$info" | sed -n 's/^run_id://p' >runid
echo "Disposable fixture is ready. Keep this terminal open."
wait "$pid"
