#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p lab/home lab/native-app/.current bin
cp bench/network.sb lab/network.sb
cd lab
download() {
 if [ ! -s "$1" ]; then curl --fail --location --retry 2 "$2" -o "$1"; fi
 echo "$3  $1" | shasum -a 256 -c -
}
download redis.tgz https://download.redis.io/releases/redis-7.2.7.tar.gz 72c081e3b8cfae7144273d26d76736f08319000af46c01515cad5d29765cead5
download ri.dmg https://github.com/RedisInsight/RedisInsight/releases/download/3.12.0/Redis-Insight-mac-arm64.dmg c468fe0049e4bc07b6332079d61c22c70235f49e721c75b6751498c1eab5f7ce
if [ ! -x redis-7.2.7/src/redis-server ]; then
 tar xzf redis.tgz
 make -C redis-7.2.7 -j4 BUILD_TLS=no redis-server redis-cli
fi
if [ ! -d "volume/Redis Insight.app" ]; then
 hdiutil attach -readonly -nobrowse -mountpoint "$PWD/volume" ri.dmg
fi
printf '%s\n' '{"private":true,"dependencies":{"playwright-core":"1.66.1"}}' > package.json
npm install --prefix "$PWD" --ignore-scripts --no-audit --no-fund
if [ ! -s encryption.key ]; then openssl rand -hex 32 > encryption.key; fi
printf '%s\n' '[{"name":"fixture","port":36581}]' >native-app/.current/profiles.json
