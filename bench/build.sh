#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p lab/tools bin
cp src/resp.blood src/growth.blood bench/*.blood lab/tools/
cd lab/tools
blood build --release -o "../../bin/${TOOL_BIN:-lab}"
