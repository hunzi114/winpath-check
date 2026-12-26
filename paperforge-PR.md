# Reject case-insensitive duplicate ZIP paths before import

Fixes #10

A ZIP containing `Main.tex` and `main.tex` returned HTTP 200 on Windows. Those entries can resolve to the same file, so the second write can overwrite the first.

This change tracks normalized entry paths in `decodeZip` after filtering metadata. An exact duplicate or a case-only variant raises `ZipFormatError` before the import handler clears the workspace or writes any files. Files in different directories can still share a basename.

The comparison uses JavaScript `toLowerCase()` on all platforms for consistent imports. This also rejects case-only variants on case-sensitive filesystems. It does not attempt to model every filesystem alias.

## Regression coverage

- A codec test covers case variants with a redundant `./` segment and permits matching basenames under distinct folders.
- A loopback HTTP test exercises both replace and merge imports. It checks the 400 response, error message, directory contents and original file contents. An unrelated entry appears first to catch partial extraction.

## Local validation

Tested on Windows with Node.js 24.22.3 against `100a39275a21420284c0a21dfd3fe85433605ce8`.

- Both new tests failed before the change and passed afterward.
- `npm test` completed with 63 passed, 2 skipped and 0 failed. The optional manuscript fixture and Pandoc were unavailable.
- `npm run build` passed with a Vite chunk-size warning.
- `git diff --check` passed.

The patch adds no dependencies. Linux CI has not been run locally.
