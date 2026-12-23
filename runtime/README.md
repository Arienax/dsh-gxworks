<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- Additional terms under Section 7 of the GNU AGPLv3 apply. See ../ADDITIONAL-TERMS.md. -->

# Bundled GXWorks Agent backend

`GXWorks-Agent-MCP-windows-x64.zip` is built with the upstream release script
from [GXWorks Agent](https://github.com/Arienax/gxworks-agent) for release `0.6.1`.
[backend.json](backend.json) records the exact source commit and cache directory identifier.
The router skill is copied verbatim from `skills/gxworks-mcp-router/` in that
checkout. The backend and the skill retain the AGPLv3 terms and notices of
their upstream release. The [plugin's additional terms](../ADDITIONAL-TERMS.md)
apply only to the material identified in [the plugin's license scope](../LICENSE-SCOPE.md).

The `dsh-gxworks` npm package includes the complete archive at
`runtime/GXWorks-Agent-MCP-windows-x64.zip`. The launcher reads the ZIP directly
from the installed package on first use.

It contains the Python runtime, MCP server, official manual catalog, engineering
templates, simulator viewer, GX Works2 and GX Works3 native helpers, and upstream license notices.
The PDFium runtime reads and renders individual official manual pages from the
GXWorks Agent manual cache.
The archive's `LICENSE`, `NOTICE`, `LICENSE-SCOPE.md`, `THIRD_PARTY_NOTICES.md`, and
`THIRD_PARTY_LICENSES/` remain intact. It contains no GX Works2 installation or
Mitsubishi manuals.

On Windows x64 the launcher extracts it to
`%LOCALAPPDATA%\dsh-gxworks\runtime\<release>\GXWorks-Agent-MCP` on first use.
Later launches reuse that release. Once it is ready, the launcher tries to remove
older version directories and skips any it cannot remove. Projects and MCP state use GXWorks Agent's
normal data directories and are not stored in this cache or the plugin directory.

To update, replace the MCP ZIP, update `backend.json` for the selected upstream
commit, and sync the skill from the matching public source checkout. Run
`npm run check`, build the tarball with `npm pack`, and install it in a temporary
directory. From the source checkout, run `npm run check-install -- <installed-package>`
against that installed copy.
Pass the directory containing the cached `JY997D55401_AG.pdf` and `JY997D55801_AB.pdf`
as a second argument to exercise offline text extraction and rendering.

## Independent I/O cases

Set `GXWORKS_ACCEPTANCE_CASES_FILE` in the environment of the MCP backend to a local JSON file you control. Use the actual ID returned by `create_project` and the project's CPU. The backend reads the file when a Ladder candidate is submitted. The cases are kept out of the generation request.

```json
{
  "schema_version": 1,
  "project_id": "replace-with-project-id",
  "plc_model": "FX3U",
  "cases": [{"case_id": "lamp", "scan_ms": 10, "steps": [
    {"at_ms": 0, "set": {"X0": 0}, "expect": {"Y0": 0}},
    {"at_ms": 10, "set": {"X0": 1}, "expect": {"Y0": 1}}
  ]}]
}
```

`behavior_result` keeps the first definite mismatch and other distinct output failures observed in the same input sequence. A repair request carries the shared inputs once and includes the affected submitted networks. Confirmed machine-readable behavior conditions can also supply checks. A model-proposed `io_example` has its own `io_example_result`.

The operator's cases share up to 24 seconds of local replay. If the time allowance expires, the result includes the last simulated time reached for that case. Replay uses the specified scan interval. Use Simulator2 to check the delivered project's actual timing.
