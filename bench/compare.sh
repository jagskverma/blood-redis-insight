#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dir=$1
runs=${2:-4}
id=$(cat lab/runid)
bin/lab trials "$id" "$dir" "$runs" 100 2
bin/lab report "$dir" "$runs"
bin/lab account "$dir" "$runs"
