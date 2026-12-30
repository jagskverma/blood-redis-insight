#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dir=$1
id=$(cat lab/runid)
mkdir -p "$dir"
(time -p bin/lab before "$id" > "$dir/before.csv") 2> "$dir/before.time"
for i in 1 2 3 4 5; do
 /usr/bin/time -l bin/lab sample "$id" >"$dir/a$i.json" 2>"$dir/a$i.time"
done
bin/lab grow "$id" > "$dir/truth.txt"
(time -p bin/lab after "$id" > "$dir/after.csv") 2> "$dir/after.time"
for i in 1 2 3 4 5; do
 /usr/bin/time -l bin/lab sample "$id" >"$dir/b$i.json" 2>"$dir/b$i.time"
 bin/lab diff "$id" "$dir/a$i.json" "$dir/b$i.json" >"$dir/delta$i.json"
done
