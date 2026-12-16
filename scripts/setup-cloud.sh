#!/usr/bin/env bash
# Run from any directory. Keep the package manager local to this invocation.
set -euo pipefail
cd "$(dirname "$0")/.."
skill=.agents/skills/ui-ux-pro-max
test -s "$skill/SKILL.md"
result=$(python3 -B "$skill/scripts/search.py" "minimalism swiss" --domain style -n 1)
grep -Fq 'minimalism-and-swiss-style' <<<"$result"
echo 'UI/UX Pro Max search OK'
[[ ${1:-} != --check-skill ]] || exit 0

node -e 'if (process.versions.node.split(".")[0] !== "24") throw Error("Select Node.js 24 for this cloud setup")'
manager=$(node -p 'require("./package.json").packageManager')
[[ "$manager" =~ ^pnpm@[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'Expected a pinned pnpm version' >&2; exit 1; }
if command -v corepack >/dev/null; then
  pm=(corepack "$manager")
else
  pm=(npx --yes "$manager")
fi
[[ "$("${pm[@]}" --version)" == "${manager#pnpm@}" ]] || { echo "Expected $manager" >&2; exit 1; }
echo "Installing with $manager"
"${pm[@]}" install --frozen-lockfile
