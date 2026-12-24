set -euo pipefail
version=$(node -p 'require("./package.json").version')
tag="v$version"
# A previous run may have pushed its release commit before uploading.
if [ "$(git log -1 --format=%s)" = "chore(release): $tag" ] &&
   [ "$(git rev-parse -q --verify "refs/tags/$tag^{commit}")" = "$(git rev-parse HEAD)" ]; then
  state=$(gh release view "$tag" --json isDraft --jq .isDraft 2>/dev/null || true)
  if [ "$state" = false ]; then
    echo "skip=true" >> "$GITHUB_OUTPUT"
    echo "$tag is already published."
    exit 0
  fi
  echo "resume=true" >> "$GITHUB_OUTPUT"
else
  # Honor a new explicit version; otherwise increment the latest released version.
  version=$(node -e '
    const tags = require("node:child_process").execFileSync("git", ["tag", "--list"], { encoding: "utf8" });
    const current = require("./package.json").version.split(".").map(Number);
    const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    const latest = tags.split(/\r?\n/).filter(tag => /^v\d+\.\d+\.\d+$/.test(tag)).map(tag => tag.slice(1).split(".").map(Number)).sort((a, b) => compare(b, a))[0];
    if (!latest || compare(current, latest) > 0) console.log(current.join("."));
    else {
      latest[2]++;
      console.log(latest.join("."));
    }
  ')
  tag="v$version"
  echo "resume=false" >> "$GITHUB_OUTPUT"
fi
echo "version=$version" >> "$GITHUB_OUTPUT"
echo "tag=$tag" >> "$GITHUB_OUTPUT"
echo "skip=false" >> "$GITHUB_OUTPUT"
