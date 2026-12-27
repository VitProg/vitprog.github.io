#!/usr/bin/env bash
set -Eeuo pipefail

command_text="${SSH_ORIGINAL_COMMAND:-}"
case "$command_text" in
  "publish "*) commit_sha="${command_text#publish }" ;;
  *) echo 'Only publish <commit-sha> is allowed.' >&2; exit 64 ;;
esac

if [[ ! "$commit_sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Invalid commit SHA.' >&2
  exit 64
fi

exec sudo -n /opt/platform/bin/vikbite-actions-deploy "$commit_sha"
