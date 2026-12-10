#!/bin/bash
set -euo pipefail

home="${SEATUNNEL_HOME:-/opt/seatunnel}"
defaults="${home}/connectors-default"
target="${home}/connectors"

mkdir -p "${target}"
if [ -d "${defaults}" ]; then
  find "${defaults}" -maxdepth 1 -type f -print0 | while IFS= read -r -d '' file; do
    name="${file##*/}"
    if [ ! -e "${target}/${name}" ]; then
      cp -p "${file}" "${target}/${name}"
    fi
  done
fi

exec "$@"
