#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Clone only the Datamine paths required for aircraft loadout generation.
work_dir="$(mktemp -d)"
trap 'rm -rf "$work_dir"' EXIT
datamine_root="$work_dir/War-Thunder-Datamine"

git clone --quiet --depth=1 --filter=blob:none --sparse \
  https://github.com/gszabi99/War-Thunder-Datamine.git "$datamine_root"

git -C "$datamine_root" sparse-checkout set --no-cone --stdin < scripts/datamine-paths.txt
while IFS= read -r path; do
  if [[ ! -e "$datamine_root/$path" ]]; then
    echo "Missing Datamine input: $path" >&2
    exit 1
  fi
done < scripts/datamine-paths.txt
VITE_DATAMINE_REV=$(git -C "$datamine_root" rev-parse HEAD)
VITE_DATAMINE_DATE=$(git -C "$datamine_root" log -1 --format=%cs)
export VITE_DATAMINE_REV VITE_DATAMINE_DATE

python -m pip install -r requirements.txt
python -m unittest discover -s tests -p 'test_*.py'
python build_static_data.py --all --clean --datamine-root "$datamine_root"

npm --prefix frontend install
npm --prefix frontend run typecheck
(cd frontend && node --experimental-strip-types --test tests/*.test.mjs)
npm --prefix frontend run build

test -f dist/index.html
