---
name: Pinned-version review
about: Monthly check of every pinned tool, image and package against its official release page
title: "Pinned-version review YYYY-MM"
labels: []
---

<!-- The monthly maintenance workflow opens this issue on the 1st of each month with the full list
     (`npm run maintenance:pins`). To open one by hand, run that command and paste its output below. -->

## How to review

For each item in the list:

1. Open its **releases** link (the project's official release or version page; for container images without
   one, the registry's tag page) and find the newest release.
2. Tick the box if the pin is current, or if the newer release is younger than **two weeks** (DevForge adopts
   versions at least two weeks old; security fixes are the exception and are adopted as soon as they are verified).
3. Otherwise open a pull request that updates the pin **everywhere it is used** (the list names the files) and
   link it here. For images, pin the new tag by digest (`name:tag@sha256:…`, from `docker buildx imagetools
   inspect name:tag`) and write the publication date in a comment where the file already does so.
4. Re-run what depends on it: the affected lessons and labs run in the pull request's CI; before merging an
   update to a tool the CI installs (`.github/actions/lesson-tools/action.yml`), also update its checksum
   handling and run the full CI suite (Actions → CI → Run workflow).
5. If a lesson's expected output changes with the new version, update the lesson, its `last_reviewed` date and
   `content_version`, and say what changed in the pull request.

Close the issue when every box is ticked. Never update a pin only to make this list shorter: an update that
changes lesson output is a content change and needs the same review as any other.

## Pinned versions

<!-- paste the output of `npm run maintenance:pins` here -->
