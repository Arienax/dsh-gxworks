<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- dsh-gxworks by Arienax. See ../ADDITIONAL-TERMS.md (AGPLv3 Section 7). -->

# DSH 桌面版工具模式对照

## 配置字段

使用场景见 [README](../README.md#72-运行机制说明)。DSH 通过当前配置的原生 `configForms` 服务保存设置。

| 模式 | `runtime.toolMode` | `runtime.toolLoading` | 行为 |
|---|---|---|---|
| 按需加载 | `direct` | `on-demand` | DSH 先提供操作摘要，按需调用 `load_tools`。宿主支持时显示 |
| 直连（默认） | `direct` | `eager` | 首轮提供全部工具 |
| 精简 | `compact` | `eager` | 需本地后端支持精简模式，插件内置后端已支持 |

## 直连与精简的用量对照

2026 年 12 月 12 日在 Windows 上使用 DeepSeek Harness Desktop 0.2.2-rc.5 和 `cn:deepseek-v4.1-flash` 完成对照。目标是比较同一插件的工具入口，以及模型服务返回的用量。

| 每组 18 题 | 直连 | 精简 |
| --- | ---: | ---: |
| DSH 收到的 GXWorks 工具数 | 84 | 3 |
| 任务完成 | 18 | 18 |
| 首次请求输入 Token 中位数 | 86,747.5 | 1,552.5 |
| 模型请求 | 47 | 78 |
| 工具调用 | 29 | 64 |
| 工具返回错误 | 2 | 6 |
| 遗漏必要步骤 | 0 | 0 |
| 输入 Token | 4,088,211 | 245,621 |
| 命中缓存的输入 Token | 3,903,488 | 196,480 |
| 未命中缓存的输入 Token | 184,723 | 49,141 |
| 按 Token 加权的命中率 | 95.48% | 79.99% |
| 输出 Token | 9,302 | 15,285 |
| 任务耗时中位数 | 6.67 秒 | 6.96 秒 |

精简模式在本轮的总输入下降 93.99%，未缓存输入下降 73.40%，输出增加 64.32%。输入降幅无法直接换算为费用降幅。计费时要分别考虑缓存读取、未命中输入和输出单价。

**缓存状态会改变结论。** 两组各出现 2 次缓存命中为零的请求，发生在不同题目。直连的这两次请求合计输入 173,831 Token，占该组全部未缓存输入的 94.1%。把任一侧出现过零命中请求的题目成对排除后，剩下 14 对任务。直连未缓存输入合计 8,777 Token，精简为 39,849 Token。此分组用于解释敏感性，未人为控制服务端缓存。

两组分别有 0 次、1 次在必需步骤完成前选错工程操作或参数。模拟服务完成指定步骤后会拒绝后续的工程操作，例如模型在窗口快照之后又尝试展开程序。工具错误数包含这些额外调用。任务完成表示指定步骤均通过操作名、原始输入结构与关键参数检查，并且 DSH 正常结束。评测没有给最终自然语言答复打分。

## 测量范围

- 使用安装目录下的 Desktop 可执行文件，在隔离的 `sdk-minimal` 配置中加载原生工具执行器、MCP Manager、当前源码插件和本地 MCP 进程。每题新开一个会话，先运行直连，再运行精简。未加载日常桌面会话、其他插件和用户工程。
- 模型经工作台配置的兼容接口运行。使用相同的系统说明、模型、推理强度和 128,000 的读取预算。按服务端返回的命中 Token 合计除以输入 Token 合计。125 次请求都收到用量字段。计时从发送任务到会话空闲，包含最终回复，排除进程启动时间。
- 工具定义与发现逻辑来自 GXWorks Agent 源码，工程动作由合成数据应答。两种模式使用同一份数据，按真实输出结构校验。实测不包含 GX Works 界面、真实编译和仿真时间。
- GX2 覆盖离线诊断、Simulator2 回执与窗口快照。GX3 覆盖设备追踪、场景恢复与编译另存。每题包含中、日、英三种表述。
- 离线交互检查另行模拟模型与用户确认窗口，核对两种模式送入设计和生成上下文的原始需求、确认回执、用户选择与参数。该检查不计入模型用量。

## 复现

从插件仓库运行 [评测脚本](../scripts/benchmark_desktop.py)。需要本机已安装 Desktop 和包含 `scripts/benchmark_mcp_discovery.py` 的 GXWorks Agent 源码，Python 环境需满足该仓库的 MCP、模型和评测依赖。若安装了不同的 Python 版本，确保插件启动器能找到同样的依赖。

```powershell
$env:GXW2_KNOWLEDGE_MODE = 'references_only'
$root = 'D:\Projects\gxworks-agent'
python scripts/benchmark_desktop.py --agent-root $root
```

默认使用离线回复。指定 `--live` 后会调用当前配置的模型并消耗额度。输出路径需为新文件，文件中保留指标和工具名。下面最后一条命令可独立执行，用于重新汇总已保存的结果。

```powershell
$result = Join-Path $env:TEMP 'gxworks-desktop-run.jsonl'
python scripts/benchmark_desktop.py --agent-root $root --live --output $result
python scripts/benchmark_desktop.py --summary $result
```

计量缺失时，汇总中的 `measured_requests` 会小于 `requests`。此时 Token 和命中率仅覆盖有完整用量的请求。
