<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- dsh-gxworks by Arienax. See ADDITIONAL-TERMS.md (AGPLv3 Section 7). -->

# dsh-gxworks

面向 DeepSeek Harness 的三菱 PLC 工程读写与自动化验证插件，支持梯形图（Ladder）、结构化文本（ST）、功能块图（FBD）及顺序功能图（SFC）。

[![npm v0.6.1](https://img.shields.io/npm/v/dsh-gxworks?label=npm&color=blue)](https://www.npmjs.com/package/dsh-gxworks) [![license: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-green)](LICENSE) [![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/arienax/dsh-gxworks)

[赞助我](https://ifdian.net/a/arienax)

**语言 / Language:** **简体中文** · [English](README.en.md)

相关链接：[Releases](https://github.com/Arienax/gxworks-agent/releases) · [npm](https://www.npmjs.com/package/dsh-gxworks) · [Issues](https://github.com/Arienax/dsh-gxworks/issues)（问题反馈与缺陷提交）

## 1. 产品概述

dsh-gxworks 将 GXWorks Agent 封装为 DeepSeek Harness（DSH）标准插件，用于在对话式工程环境中执行 `.gxw` / `.gx3` 工程解析、程序候选生成及受支持程序对象的离线修改，覆盖 Ladder、ST、FBD 与 SFC 四类编程语言。插件注册 `gxworks-mcp-router` 路由技能，可根据任务意图自动调度底层工具。

`dsh-gxworks@0.6.1` 为单一独立 npm 包，内置 `runtime/GXWorks-Agent-MCP-windows-x64.zip`，无需额外配置 Python 环境。各版本首次启动时自动解压至本地目录，后续启动直接复用；解压完成后系统将尝试清理旧版本运行时目录（处于占用状态的目录可能予以保留）。

## 2. 发行信息

**0.6.1** 内置 [GXWorks Agent 0.6.1](https://github.com/Arienax/gxworks-agent/releases/tag/v0.6.1)，可在插件设置中选择按需加载、直连或精简模式。

| 插件版本 | 内置后端 | 源码提交 |
| --- | --- | --- |
| `dsh-gxworks@0.6.1` | GXWorks Agent `0.6.1`（MCP，Windows x64） | [`da279ce`](https://github.com/Arienax/gxworks-agent/commit/da279ce17388b75615df3e7691420860fa307021) |

在「插件 → GXWorks Agent → 工具设置」按使用场景选择模式。

## 3. 核心能力

- **GX Works2 工程处理**：支持四语言 `.gxw` 文件的离线编写与编辑，无需预装三菱官方软件。在已安装 GX Works2 的本地环境中，支持调用原生编译器执行编译，并通过 Simulator2 观测运行状态。
- **GX Works3 工程处理**：支持 21 款可编程非安全 CPU（4 款 iQ-F、17 款 iQ-R）的 LD / ST 编写、原生编译、静态安全检查，以及 Simulator3 上电采样与多步激励仿真（输出 I/O 覆盖率）。已安装 GX Works3 时可执行原生编译，Simulator3 由后端自动拉起隔离实例；安全 CPU 的受保护工程需在官方 GUI 中继续操作。
- **官方手册检索**：内置 89 本三菱官方手册的目录元数据，提供 `dl.mitsubishielectric.com` 官方 PDF 直链、章节及页码索引（不含厂商 PDF 原文及离线全文索引）。`read_official_manual_pages` 通过内置 `pypdfium2` 按需在本地缓存官方 PDF，并按指定页码提取正文或渲染 PNG 图像。

## 4. 许可与合规声明

插件由 Arienax 原创，采用 [AGPL-3.0-only](LICENSE)。标注适用的材料须遵守[第 7 条附加条款](ADDITIONAL-TERMS.md)。另见[许可范围](LICENSE-SCOPE.md)与[署名声明](NOTICE)。

内置的 GXWorks Agent 0.6.1 后端及同步的路由技能保留各自的上游许可与声明。详见[对应源码提交](https://github.com/Arienax/gxworks-agent/commit/da279ce17388b75615df3e7691420860fa307021)与[运行时说明](runtime/README.md)。

分发受许可约束的二进制版本时，须按 AGPL 第 6 条提供对应源码。如修改程序并使用户通过网络远程与之交互，须按第 13 条向这些用户显著提供免费取得该版本对应源码的方式。独立生成的 PLC 程序不会仅因使用此工具而自动适用 AGPL。

## 5. 安装与部署

### 5.1 运行前提

- 操作系统：Windows x64
- 运行环境：Node.js ≥ 24.9
- 宿主版本：DeepSeek Harness ≥ 0.2.2-rc.3 且 < 0.4.0（需使用包含 MCP 管理服务的 Web 或 Desktop profile）

### 5.2 部署说明

GXWorks MCP 服务由宿主的 MCP 管理服务统一注册与托管，可在宿主界面查看连接状态；禁用或卸载插件时将同步停止该服务。首次启动需在本地解压完整后端运行时，启动超时上限为 10 分钟。

### 5.3 安装命令

以下命令中的 `web` 请替换为实际使用的 profile 名称：

```powershell
# 从 npm 安装
dsh plugin --profile web add dsh-gxworks

# 或从 GitHub 仓库安装
dsh plugin --profile web add github:Arienax/dsh-gxworks
```

如使用插件市场，添加[对应市场索引](https://arienax.github.io/dsh-gxworks/index.json)后即可检索并安装本插件。

## 6. 操作指南

完成安装后，在对应 profile 的对话界面中直接使用自然语言下达工程指令即可，无需手动指定底层工具名称。

### 6.1 典型应用场景

| 应用场景 | 自然语言指令示例 | 后端执行逻辑 |
| --- | --- | --- |
| 环境与会话检测 | “GX Works2 安装在何处？当前打开了哪个工程？” | 调用 `list_gxworks2_sessions`，返回可执行文件路径，并分别列出窗口与工程状态。 |
| 现有工程解析 | “读取 `D:\plc\line1.gxw`，说明 MAIN 的启动条件与联锁逻辑。” | 调用 `inspect_gxw_project` 解析外部工程，通过 `read_network` 逐网络展开逻辑。 |
| 软元件溯源 | “MAIN 中 M20 的作用是什么？在哪些梯级被驱动？” | 检索当前程序，定位目标软元件所在的网络、梯级及所有写入点。 |
| 参数局部修改 | “将 `MOV K100 D200` 修改为 K200，保持其余逻辑不变。” | 定位目标网络 → 调用 `patch_program` 生成差异候选 → 经操作员确认后保存新版本。 |
| 增量逻辑插入 | “在 Y0 输出梯级前增加联锁：X12 未到位时禁止 Y0 输出。” | 读取相关网络 → 提交局部修改候选 → 输出变更差异供核对。 |
| 活动窗口实时编辑 | “将 GX Works2 当前打开的 MAIN 梯级块替换为带互锁版本，修改后由人工保存。” | 执行活动窗口编辑：梯形图调用 `read_live_ladder` / `apply_live_ladder_diff`；ST 调用 `read_gxworks2_active_st` / `edit_st_selection`（需可交互桌面及已绑定工程）。 |
| 新建程序（GX Works2） | “FX3U：X0 启动、X1 停止、X2 急停常闭。启动后 Y0 输送带运行，延时 3 秒 Y1 气缸伸出，X3 到位后 Y1 退回；急停立即断开全部输出。输出梯形图并附中文软元件注释。” | 创建工程 → 生成 Ladder 候选 → 静态检查 → 调用 GX Works2 原生编译 → 冷重开回读核验。 |
| 开放式工艺方案设计 | “三色物料分拣：提供 2～3 种分拣与计数方案，选定后再生成代码。” | 路由至 Design 模式，先行输出备选方案与待定参数，待用户确认后再执行生成。 |
| 跨品牌程序移植 | “将该段西门子 ST 代码改写为 FX5U 适用的 ST，编译通过后导出文件。” | 结合源机型执行静态预检，按目标 CPU 指令集与软元件规范完成改写。 |
| 新建程序（GX Works3） | “新建 FX5U 工程，使用 ST 编写 10 秒定时交替输出逻辑，编译通过后输出 `.gx3` 文件。” | `validate_gx3_st` 预检 → `create_gx3_project` → `lint_gx3_project` → `compile_gx3_project` → 冷重开核验。 |
| 仿真逻辑验证 | “通过 Simulator3 运行：X2 置 1 后读取 Y0 与 D20，验证是否符合预期。” | 调用 `run_gx3_simulator_scenario` 写入激励输入、等待扫描周期、读取输出并执行逐步断言。 |
| 运行状态与波形监控 | “连接 Simulator2，读取 X0、Y0 当前值，并录制 10 秒波形。” | 调用 `connect_simulator` + `read_simulator_devices` / `start_simulator_trace`。 |
| 手册与故障码查询 | “查询 FX3U 的 SPD 指令用法及页码”；“错误码 0x1903 的含义是什么？” | 检索内置手册目录定位手册与页码 → 调用 `read_official_manual_pages` 提取原文或渲染页面图像。 |
| 静态安全审计 | “列出本程序中的联锁缺失、双线圈、扫描顺序异常及重复写入问题。” | GX Works3 调用 `lint_gx3_project`，GXW 调用 `get_diagnostics`，逐项输出问题位置与修复建议。 |
| 导出 CSV 核对 | “核对以下从 GX Works2 导出的程序 CSV 与注释 CSV 中 MAIN 的动作顺序。” | 调用 `inspect_gxworks2_csv_files` 按网络逐行解析，并与软元件注释对照输出。 |

### 6.2 典型工作流示例

**输入需求**：“FX3U 控制输送线：X0 启动按钮，X1 停止按钮，X2 急停常闭触点，X3 气缸伸出到位。按下启动后 Y0 输送带运行；延时 3 秒后 Y1 气缸伸出，X3 到位后 Y1 退回；按下停止需等待当前循环结束后停机，急停触发时立即断开 Y0、Y1。生成梯形图并配置中文软元件注释。”

**系统执行流程**：

1. **模式判定与工程构建**：后端识别输入包含完整步序与时序规范，自动路由至 Direct 模式，创建工程并生成梯形图程序候选。
2. **候选审查与迭代**：输出各网络的触发条件、输出逻辑、软元件列表及注释；如需调整（例如“将第 2 段延时修改为 5 秒”），系统基于当前候选执行增量修改。
3. **原生编译与回读核验**：当本机已安装 GX Works2 时，后端自动在临时目录拉起 GX Works2 实例执行原生编译，并执行冷重开回读，返回编译状态与注释抽检结果。
4. **仿真激励验证**：输入断言条件（例如“X0 按下 3 秒后 Y1 应为 1，触发急停后 Y0、Y1 均应为 0”），系统调用仿真器执行对应激励序列并输出验证报告。

## 7. 环境要求与兼容性矩阵

### 7.1 离线与原生能力边界

- **离线能力（无需安装三菱软件）**：`.gxw` / `.gx3` 工程读写、四语言程序生成与修改、静态安全检查、文件导出均可在本地独立完成。
- **原生能力（依赖本机已安装的官方软件）**：
  - GX Works2 机型（FX、Q、L）：安装 GX Works2 后支持原生编译、冷重开回读；配合 Simulator2 支持运行状态观测。
  - GX Works3 机型（iQ-F、iQ-R，共 21 款）：安装 GX Works3 后支持原生编译、保存、冷重开，以及 Simulator3 多步仿真（由后端自动启动并返回 I/O 覆盖率）。
  - 真实 PLC 只读采集：需安装 MX Component 并完成逻辑站配置。

### 7.2 运行机制说明

在 DSH 的「插件 → GXWorks Agent → 工具设置」按使用场景选择模式。

| 模式 | 推荐使用场景 |
|---|---|
| **按需加载（推荐）** | 日常编程、工程查阅、局部修改 |
| 直连 | 集中调试、多模块联调、反复验证 |
| 精简 | 大型工程分析、跨程序审查、多轮排障 |

等当前操作完成后点击「保存并重新连接」。重连后请重新确认尚未提交的设计草稿。「恢复默认」会预览继承值，保存后才生效。

高级设置可调整本地读取预算（`readBudgetTokens`，1,000–128,000）、工具超时秒数（`toolTimeoutSeconds`，默认 600）和自动重连（`autoReconnect`）。选择可信源码目录时会启动其中的 Python 入口。外部 HTTP 模式由远端提供工具。页面的 `httpEndpoint` 留空时使用配置文件的 `url` 和 `headers`，新地址不会继承原请求头。

本地开发可在 DSH profile 的 `cordis.patch.yml` 覆盖插件配置。将下面的路径换成本地源码仓库，安装该仓库的 MCP Python 依赖后刷新插件连接。

```yaml
- id: dsh-gxworks
  config:
    runtime:
      mode: source
      sourcePath: D:/Projects/gxworks-agent
      hotReload: true
      toolMode: compact
```

`source` 直接启动仓库的 Python 入口，支持 `workspace` 指定工程目录。设为 `bundled` 使用包内发行版。对接已部署的 Streamable HTTP MCP 时使用 `mode: external`、`url` 和可选的 `headers`。已有安装继续沿用其启动器和安装根设置。

精简模式提供 `gxworks_discover`、`gxworks_read` 和 `gxworks_apply`，DSH 的实际调用名带 `mcp__gxworks__` 前缀。GX2 与 GX3 均可按需获取参数。三种模式都会传入用户原始需求和追问答复，保留方案确认、修改意见和补填参数。确认只接受当前会话中用户选定的草稿、方案和参数答案。

配置字段和用量对照见[桌面版工具模式](docs/desktop-tool-modes.md)。

- **环境自检**：调用 `inspect_native_environment` 可检索本机已安装的官方软件及注册表状态；若缺失必要组件，相关调用将返回 `CAPABILITY_UNSUPPORTED` 并提示替代方案。
- **生成模式路由**：新建程序时由后端自动决策——需求包含完整步序、时序、算法或明确要求直接生成时走 Direct 模式；涉及开放式工艺权衡时走 Design 模式（支持[独立用例格式](runtime/README.md#independent-io-cases)）。
- **长输出截断处理**：当返回数据量较大时，DSH 可能先行展示摘要并附带完整文件链接，按提示查阅全文即可。

## 8. 维护：更新与卸载

```powershell
# 更新插件
dsh plugin --profile web update dsh-gxworks

# 卸载插件
dsh plugin --profile web remove dsh-gxworks
```

---

## ☕ 请我喝咖啡

如果 GXWorks Agent 帮你省了时间，欢迎通过[爱发电](https://ifdian.net/a/arienax)或用微信扫描下方赞赏码，请我喝杯咖啡。谢谢你的支持！

![微信赞赏码](assets/wechat-reward.jpg)

## 商业授权

遵守 AGPL 及适用附加条款即可商用，无需另行授权。如需洽谈其他许可条件，例如闭源再分发或 OEM 集成，请联系 Arienax [Arienax1226@gmail.com](mailto:Arienax1226@gmail.com)。
