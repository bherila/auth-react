#!/usr/bin/env bash
# Read-only check. Run from a full checkout of main, including annotated tags.
set -euo pipefail

ref="refs/tags/$GITHUB_REF_NAME"
# The ref must name an annotated tag of the commit this run releases.
tag=$(git rev-parse --verify "$ref^{tag}")
commit=$(git rev-parse --verify "$ref^{commit}")
[[ $(git rev-parse --verify "$ref") == "$tag" ]]
[[ $(git rev-parse --verify "$GITHUB_SHA^{commit}") == "$commit" ]]

if ! git merge-base --is-ancestor "$commit" refs/remotes/origin/main; then
  echo "::error::$GITHUB_REF_NAME points at $commit, which is not on main."
  exit 1
fi

repo="repos/$GITHUB_REPOSITORY/git"
[[ $(gh api "$repo/ref/tags/$GITHUB_REF_NAME" --jq '.object.sha') == "$tag" ]]
gh api "$repo/tags/$tag" | jq -e --arg name "$GITHUB_REF_NAME" --arg commit "$commit" '
  .verification.verified == true and .tag == $name and
  .object.type == "commit" and .object.sha == $commit' >/dev/null
