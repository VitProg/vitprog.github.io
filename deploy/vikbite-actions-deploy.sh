#!/usr/bin/env bash
set -Eeuo pipefail

commit_sha="${1:-}"
if [[ ! "$commit_sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Expected a full lowercase commit SHA.' >&2
  exit 64
fi

exec 9>/run/lock/vikbite-site-actions.lock
flock -n 9 || { echo 'Another vikbite.eu deployment is running.' >&2; exit 75; }

base='/opt/platform/sites'
site="$base/vikbite"
[[ -d "$site" ]] || { echo "Site directory missing: $site" >&2; exit 66; }

tmp_dir="$(mktemp -d /tmp/vikbite-actions.XXXXXX)"
archive="$tmp_dir/site.tar.gz"
stage=''
cleanup() {
  local status=$?
  rm -rf -- "$tmp_dir"
  if [[ -n "$stage" && -d "$stage" ]]; then
    case "$stage" in
      "$base"/.vikbite.stage.*) rm -rf -- "$stage" ;;
      *) echo "Refusing to remove unexpected stage path: $stage" >&2 ;;
    esac
  fi
  exit "$status"
}
trap cleanup EXIT

cat > "$archive"
entries="$(tar -tzf "$archive")"
while IFS= read -r entry; do
  case "$entry" in
    index.html|es/|es/index.html|ru/|ru/index.html|assets/|assets/mark.svg|assets/portrait.jpg|robots.txt|sitemap.xml) ;;
    *) echo "Unexpected archive path: $entry" >&2; exit 65 ;;
  esac
done <<< "$entries"
for required in index.html es/index.html ru/index.html assets/mark.svg assets/portrait.jpg robots.txt sitemap.xml; do
  grep -Fxq "$required" <<< "$entries" || { echo "Required site file missing: $required" >&2; exit 65; }
done

stage="$(mktemp -d "$base/.vikbite.stage.XXXXXX")"
tar -xzf "$archive" -C "$stage" --no-same-owner
for required in index.html es/index.html ru/index.html assets/mark.svg assets/portrait.jpg robots.txt sitemap.xml; do
  [[ -s "$stage/$required" ]] || { echo "Extracted file missing or empty: $required" >&2; exit 65; }
done

chown -R runner:deploy "$stage"
find "$stage" -type d -exec chmod 755 {} +
find "$stage" -type f -exec chmod 644 {} +
backup="$base/vikbite.backup.$(date -u +%Y%m%dT%H%M%SZ).${commit_sha:0:8}"
mv "$site" "$backup"
if ! mv "$stage" "$site"; then
  mv "$backup" "$site"
  echo 'Could not activate the new site; restored the previous directory.' >&2
  exit 1
fi
stage=''
printf 'Published vikbite.eu at %s; backup: %s\n' "$commit_sha" "$backup"
