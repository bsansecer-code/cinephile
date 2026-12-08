#!/usr/bin/env bash
# Schreibt eine neue App-Version (vor jedem Veröffentlichen). Offene Apps merken so, dass es ein Update gibt.
cd "$(dirname "$0")/.."
v=$(date -u +%Y%m%d%H%M%S)
echo "const APP_VERSION = '$v';" > js/version.js
echo "{\"v\":\"$v\"}" > version.json
echo "Version $v"
