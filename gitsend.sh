#!/bin/bash
set -euo pipefail

if [ $# -eq 0 ]; then
    echo "Usage: ./gitsend.sh <commit message>" >&2
    exit 1
fi

git add .
if ! git commit -m "$*"; then
    echo "Hooks changed or blocked files; re-staging and retrying once..." >&2
    git add .
    git commit -m "$*"
fi
git push