#!/usr/bin/env bash
# Runs commands that don't need each other at the same time, and prints what
# each one said in a group of its own. Fails when any of them failed.
#
#   side-by-side.sh "Lint=bun run lint" "Types=bun run typecheck"
set -uo pipefail

[ $# -gt 0 ] || { echo 'side-by-side.sh: nothing to run' >&2; exit 2; }
logs=$(mktemp -d) || exit 1
trap 'rm -rf "$logs"' EXIT
pids=()
for job in "$@"; do
  (
    start=$SECONDS
    status=0
    bash -c "${job#*=}" > "$logs/${#pids[@]}" 2>&1 || status=$?
    echo $((SECONDS - start)) > "$logs/${#pids[@]}.seconds"
    exit "$status"
  ) &
  pids+=($!)
done

failed=0
for i in "${!pids[@]}"; do
  job=$((i + 1))
  title=${!job%%=*}
  # By number, since a bare `wait` forgets how each one ended.
  status=0
  wait "${pids[$i]}" || status=$?
  echo "::group::$title ($(cat "$logs/$i.seconds" 2>/dev/null || echo '?') s, exit $status)"
  cat "$logs/$i"
  echo
  echo "::endgroup::"
  if [ "$status" -ne 0 ]; then
    echo "::error::$title failed with exit code $status"
    failed=1
  fi
done
exit "$failed"
