#!/bin/sh
set -eu

cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -f "$work/alerts.yml" "$work/test.yml" && rmdir "$work"' EXIT
cp alerts.yml ../test.yml "$work/"
promtool test rules "$work/test.yml"
