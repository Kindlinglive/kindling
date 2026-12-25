#!/usr/bin/env bash
# Runs every supabase/tests/*.sql pgTAP file against a HOSTED project without
# Docker (`supabase test db --remote` needs Docker even for remote targets).
# Each file runs in its own transaction that installs pgTAP and is rolled
# back, so nothing (extension, fixtures, scratch tables) is left behind.
# finish(true) raises if any assertion fails, so a non-zero exit = failure.
#
# Usage: scripts/pgtap-remote.sh <project-ref>     # staging only, never production
set -euo pipefail

ref="${1:?usage: scripts/pgtap-remote.sh <project-ref>}"
if [ "$ref" = "qnjxuudteihckureqbte" ]; then
  echo "Refusing to run test fixtures against kindling-production." >&2
  exit 2
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
status=0

for f in "$root"/supabase/tests/*.sql; do
  name="$(basename "$f")"
  {
    echo "begin;"
    echo "create extension if not exists pgtap with schema extensions;"
    echo "set search_path = public, extensions;"
    sed -e '/^begin;$/d' -e 's/^select \* from finish();$/select * from finish(true);/' "$f"
  } > "$tmp/$name"

  if out="$(npx supabase db query --remote="$ref" --yes -f "$tmp/$name" -o json 2>&1)" \
     && ! grep -q '"_tag":"Error"\|unexpected status' <<<"$out"; then
    echo "ok   $name"
  else
    echo "FAIL $name"
    grep -o 'ERROR:[^\\"]*' <<<"$out" | head -3 || true
    status=1
  fi
done

exit $status
