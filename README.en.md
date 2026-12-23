<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- dsh-gxworks by Arienax. See ADDITIONAL-TERMS.md (AGPLv3 Section 7). -->

# dsh-gxworks

A DeepSeek Harness plugin for Mitsubishi PLC project authoring, editing and automated verification, covering Ladder, Structured Text (ST), Function Block Diagram (FBD) and Sequential Function Chart (SFC).

[![npm v0.6.1](https://img.shields.io/npm/v/dsh-gxworks?label=npm&color=blue)](https://www.npmjs.com/package/dsh-gxworks) [![license: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-green)](LICENSE) [![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/arienax/dsh-gxworks)

[Sponsor me](https://ifdian.net/a/arienax)

**语言 / Language:** [简体中文](README.md) · **English**

Links: [Releases](https://github.com/Arienax/gxworks-agent/releases) · [npm](https://www.npmjs.com/package/dsh-gxworks) · [Issues](https://github.com/Arienax/dsh-gxworks/issues) (bug reports and feature requests)

## 1. Overview

dsh-gxworks packages GXWorks Agent as a standard DeepSeek Harness (DSH) plugin for analysing `.gxw` / `.gx3` projects, generating program candidates and editing supported program objects offline inside a conversational engineering session, across Ladder, ST, FBD and SFC. The plugin registers the `gxworks-mcp-router` skill, which selects the underlying tools from the task intent.

`dsh-gxworks@0.6.1` is a single self-contained npm package with `runtime/GXWorks-Agent-MCP-windows-x64.zip` bundled, so no separate Python setup is required. Each version extracts to a local directory on first launch and is reused afterwards; once extraction completes, the plugin tries to remove older runtime directories, and directories still in use may be kept.

## 2. Release information

Version **0.6.1** bundles [GXWorks Agent 0.6.1](https://github.com/Arienax/gxworks-agent/releases/tag/v0.6.1). Choose On-demand, Direct or Compact in the plugin settings.

| Plugin version | Bundled backend | Source commit |
| --- | --- | --- |
| `dsh-gxworks@0.6.1` | GXWorks Agent `0.6.1` (MCP, Windows x64) | [`da279ce`](https://github.com/Arienax/gxworks-agent/commit/da279ce17388b75615df3e7691420860fa307021) |

Choose a mode for your task under **Plugins → GXWorks Agent → Tool settings**.

## 3. Core capabilities

- **GX Works2 projects**: offline authoring and editing of `.gxw` files in all four languages with no Mitsubishi software installed. On a machine with GX Works2, the plugin compiles through the native compiler and observes run state through Simulator2.
- **GX Works3 projects**: LD / ST authoring, native compilation, static safety checks, and Simulator3 power-on sampling with multi-step stimulus scenarios (with I/O coverage) on 21 programmable non-safety CPUs (4 iQ-F and 17 iQ-R). With GX Works3 installed it compiles natively, and the backend launches an isolated Simulator3 instance itself; protected safety CPU projects must continue in the vendor GUI.
- **Official manual lookup**: metadata for 89 official Mitsubishi manuals, with direct `dl.mitsubishielectric.com` PDF links, sections and page numbers (vendor PDF originals and offline full-text indexes are excluded). `read_official_manual_pages` uses bundled `pypdfium2` to cache official PDFs locally on demand and extract text or render PNG images for selected pages.

## 4. License and compliance

Arienax developed this plugin under [AGPL-3.0-only](LICENSE). The [Section 7 terms](ADDITIONAL-TERMS.md) apply to marked material. See [license scope](LICENSE-SCOPE.md) and [NOTICE](NOTICE).

The bundled GXWorks Agent 0.6.1 backend and the synchronized router skill retain their upstream licenses and notices. See the [corresponding source commit](https://github.com/Arienax/gxworks-agent/commit/da279ce17388b75615df3e7691420860fa307021) and [runtime notes](runtime/README.md).

When distributing covered binaries, provide Corresponding Source under AGPL Section 6. If users interact remotely with your modified version over a network, prominently offer them access to its Corresponding Source at no charge under Section 13. Independent PLC programs do not become AGPL-covered merely because you generated them with this tool.

## 5. Installation and deployment

### 5.1 Requirements

- Operating system: Windows x64
- Runtime: Node.js ≥ 24.9
- Host: DeepSeek Harness ≥ 0.2.2-rc.3 and < 0.4.0 (a Web or Desktop profile with the MCP manager service)

### 5.2 Deployment notes

The host's MCP manager registers and hosts the GXWorks MCP service, and its connection status is visible in the host. Disabling or uninstalling the plugin stops that service as well. The first launch extracts the complete backend runtime locally, with a 10-minute startup allowance.

### 5.3 Install commands

Replace `web` below with the profile you actually use:

```powershell
# Install from npm
dsh plugin --profile web add dsh-gxworks

# Or install from the GitHub repository
dsh plugin --profile web add github:Arienax/dsh-gxworks
```

To install from the marketplace, add the [market index](https://arienax.github.io/dsh-gxworks/index.json) first.

## 6. Usage

Once installed, give engineering instructions in natural language in the chat of the same profile; there is no need to name the underlying tools.

### 6.1 Typical scenarios

| Scenario | Example instruction | What the backend does |
| --- | --- | --- |
| Environment and session check | “Where is GX Works2 installed, and which project is open?” | Calls `list_gxworks2_sessions`, returning the executable path and listing windows and project state separately. |
| Existing project analysis | “Read `D:\plc\line1.gxw` and explain the start conditions and interlocks in MAIN.” | Calls `inspect_gxw_project` for the external project, then `read_network` network by network. |
| Device investigation | “What does M20 do in MAIN, and which rungs drive it?” | Searches the current program and locates the network, rungs and every write site for the device. |
| Local parameter change | “Change `MOV K100 D200` to K200 and leave the rest alone.” | Locates the network → `patch_program` produces a diff candidate → the new version is saved after operator confirmation. |
| Incremental logic insertion | “Add an interlock before the Y0 rung: block Y0 while X12 is not made.” | Reads the related networks → submits a partial candidate → reports the change diff for review. |
| Live editing in the open editor | “Replace the MAIN rung block currently open in GX Works2 with the interlocked version and let me save it.” | Active-window editing: `read_live_ladder` / `apply_live_ladder_diff` for ladder, or `read_gxworks2_active_st` / `edit_st_selection` for ST (requires an interactive desktop and a bound project). |
| New program (GX Works2) | “FX3U: X0 start, X1 stop, X2 emergency stop (NC). After start Y0 runs the conveyor, 3 s later Y1 extends the cylinder, Y1 retracts when X3 is made, and the emergency stop drops every output immediately. Give me the ladder with Chinese device comments.” | Creates the project → generates a Ladder candidate → static checks → native compilation with GX Works2 → cold reopen and readback. |
| Open-ended process design | “Three-colour sorting: give me 2–3 sorting and counting approaches, then generate code after I choose.” | Routes to Design, presents candidate approaches and open parameters, and generates after the user confirms. |
| Cross-vendor migration | “Rewrite this Siemens ST for FX5U and export the file once it compiles.” | Static pre-check against the source model, then a rewrite following the target CPU instruction set and device rules. |
| New program (GX Works3) | “New FX5U project, ST with a 10 s timer alternating output, and output the `.gx3` once it compiles.” | `validate_gx3_st` pre-check → `create_gx3_project` → `lint_gx3_project` → `compile_gx3_project` → cold reopen. |
| Simulation verification | “Run it in Simulator3: set X2 to 1 and read Y0 and D20 to confirm the expected result.” | `run_gx3_simulator_scenario` writes stimulus inputs, waits for scan cycles, reads outputs and asserts each step. |
| Run state and waveform monitoring | “Connect Simulator2, read the current X0 and Y0 values and record 10 seconds.” | `connect_simulator` plus `read_simulator_devices` / `start_simulator_trace`. |
| Manual and fault-code lookup | “How does SPD work on FX3U? Give me the page.” “What does error 0x1903 mean?” | Locates the manual and pages in the built-in catalog → `read_official_manual_pages` extracts the text or renders the page image. |
| Static safety audit | “List the missing interlocks, double coils, scan-order problems and duplicate writes in this program.” | `lint_gx3_project` for GX Works3 and `get_diagnostics` for GXW, each with location and repair advice. |
| CSV cross-check | “Cross-check the action sequence in MAIN against these program and comment CSVs exported from GX Works2.” | `inspect_gxworks2_csv_files` parses network by network and compares against the device comments. |

### 6.2 Worked example

**Request**: “An FX3U runs a conveyor: X0 starts, X1 stops, X2 is the NC emergency stop, X3 confirms the cylinder is extended. After start, Y0 runs the conveyor; 3 seconds later Y1 extends the cylinder, and Y1 retracts when X3 is made. Stop waits for the current cycle to finish; the emergency stop drops Y0 and Y1 immediately. Generate the ladder and add Chinese device comments.”

**Execution flow**:

1. **Mode selection and project creation**: the backend recognises a complete sequence and timing specification, routes to Direct, creates the project and generates the ladder candidate.
2. **Candidate review and iteration**: it reports the conditions, output logic, device list and comments of every network; a follow-up such as “change the second delay to 5 seconds” becomes an incremental revision of the current candidate.
3. **Native compilation and readback**: with GX Works2 installed, the backend starts a GX Works2 instance in a temporary directory for native compilation and cold-reopens the result, reporting compile status and a spot check of the comments.
4. **Simulation verification**: given assertion conditions such as “three seconds after X0, Y1 should be 1; after the emergency stop both Y0 and Y1 should be 0”, the simulator runs the stimulus sequence and returns a verification report.

## 7. Requirements and compatibility

### 7.1 Offline and native capability boundary

- **Offline (no Mitsubishi software required)**: reading and writing `.gxw` / `.gx3` projects, generating and editing programs in all four languages, static safety checks and file export all run locally.
- **Native (requires the vendor software installed locally)**:
  - GX Works2 CPUs (FX, Q, L): with GX Works2 installed, native compilation and cold-reopen readback; together with Simulator2, run-state observation.
  - GX Works3 CPUs (iQ-F and iQ-R, 21 in total): with GX Works3 installed, native compilation, save and cold reopen, plus Simulator3 multi-step scenarios (launched by the backend, returning I/O coverage).
  - Real PLC read-only sampling: install MX Component and configure the logical station.

### 7.2 Runtime behaviour

Open **Plugins → GXWorks Agent → Tool settings** and choose a mode for your task.

| Mode | Recommended uses |
|---|---|
| **On-demand (recommended)** | Everyday programming, project review and small edits |
| Direct | Intensive debugging, module integration and repeated checks |
| Compact | Large project analysis, cross-program reviews and extended troubleshooting |

Wait for active calls to finish, then select **Save and reconnect**. Review pending design drafts again after reconnecting. **Restore defaults** previews inherited settings until saved.

Advanced settings include the local read budget (`readBudgetTokens`, 1,000–128,000), tool timeout (`toolTimeoutSeconds`, default 600) and `autoReconnect`. Choose a trusted source folder because its Python entry point will run. External HTTP servers supply their own tools. Leave `httpEndpoint` blank to use the profile’s `url` and `headers`. A new address gets no inherited headers.

Compact mode exposes `gxworks_discover`, `gxworks_read` and `gxworks_apply` under the DSH prefix `mcp__gxworks__` for both GX2 and GX3. All three modes preserve original user messages, answers, draft review, revision requests and parameter collection. Confirmation must match the current session's approved draft, approach and parameter answers.

See [Desktop tool modes](docs/desktop-tool-modes.md) (Chinese) for configuration fields and usage comparisons.

For source development, override the `dsh-gxworks` entry in the profile's `cordis.patch.yml`. Set `config.runtime.mode` to `source`, `sourcePath` to the absolute checkout path and `hotReload` to `true`. The source checkout needs its MCP Python dependencies. Set `workspace` to choose an engineering directory. Use `mode: bundled` to select the packaged runtime explicitly, or `mode: external` with `url` and optional `headers` to connect to a Streamable HTTP MCP endpoint.

- **Environment self-check**: `inspect_native_environment` reports the installed vendor software and registry state; when a required component is missing, related calls return `CAPABILITY_UNSUPPORTED` together with alternatives.
- **Generation-mode routing**: for new programs the backend decides automatically — a complete sequence, timing, algorithm or an explicit request to generate directly uses Direct; open-ended process trade-offs use Design (with the [independent case format](runtime/README.md#independent-io-cases)).
- **Long output handling**: for large responses, DSH may first show a summary with a link to the complete file; follow that link to read the full result.

## 8. Maintenance: update and uninstall

```powershell
# Update the plugin
dsh plugin --profile web update dsh-gxworks

# Uninstall the plugin
dsh plugin --profile web remove dsh-gxworks
```

---

## ☕ Buy me a coffee

If GXWorks Agent has saved you time, you can buy me a coffee on [Afdian](https://ifdian.net/a/arienax) or scan the code below with WeChat. Thanks for your support!

![WeChat tip code](assets/wechat-reward.jpg)

## Commercial licensing

Commercial use under the AGPL and applicable additional terms requires no separate license. To discuss other terms for proprietary redistribution or OEM integration, contact Arienax [Arienax1226@gmail.com](mailto:Arienax1226@gmail.com).
