# 开发辅助工具

本项目在 Windows 开发机上使用以下工具辅助 OpenSpec 管理、代码检索、代码审查、Java 测试生成和 Vue 自动化测试。

## OpenSpec CLI

- 包：`@fission-ai/openspec`
- 版本：`2.3.0`
- 安装命令：

```powershell
npm.cmd install -g @fission-ai/openspec@2.3.0
```

- 常用命令：

```powershell
openspec list
openspec status --change add-seatunnel-native-frontend
openspec validate --all
openspec view
```

当前仓库全部 OpenSpec change 已通过 `openspec validate --all`。

## CodeGraph

- 包：`@colbymchenry/codegraph`
- 版本：`1.6.7`
- Codex MCP 已写入 `~/.codex/config.toml`。
- 当前可用索引位于 `RuoYi-Cloud-Vue3/.codegraph/`，覆盖 197 个 Vue/TypeScript/JavaScript 文件、3799 个节点和 8964 条关系。
- 组件目录和整个仓库的源码体量过大，未保留整仓索引；需要分析后端时，应在对应模块目录单独执行 `codegraph init`。
- `.codegraph/.gitignore` 会忽略索引自身，避免把索引文件提交到 Git。

常用命令：

```powershell
Set-Location RuoYi-Cloud-Vue3
codegraph status
codegraph explore "streamExecute JobManager"
codegraph callers streamExecute
codegraph impact JobManager
codegraph sync
```

重启 Codex 后可加载 `codegraph_explore` MCP 工具。CodeGraph 的 Codex hook 首次使用时需要在 `/hooks` 中确认信任。

## CodeRabbit CLI

- 版本：`0.9.9`
- 安装目录：`%LOCALAPPDATA%\Programs\coderabbit`
- 官方安装命令：

```powershell
irm https://cli.coderabbit.ai/install.ps1 | iex
```

首次使用需要登录：

```powershell
coderabbit auth login
coderabbit doctor
coderabbit review
coderabbit review --agent
```

当前 CLI、Git 仓库、后端服务和 WebSocket 检查通过，浏览器 OAuth 登录已完成。CodeRabbit skills 安装计划会同时修改 Codex、Claude Code 和 GitHub Copilot 的技能目录，执行前需要明确确认目标。

## Diffblue Agents

- 版本：`1.2.2-98ab475-windows_amd64`
- 官方 Windows 安装命令：

```powershell
irm https://release.diffblue.com/diffblue-agents/install.ps1 | iex
```

常用命令：

```powershell
diffblue-agents version
diffblue-agents workflows
diffblue-agents run regression-unit-tests
diffblue-agents license activate <KEY>
```

Cover 的回归测试生成工作流需要有效许可证，并需要 Diffblue 支持的 AI coding agent（Claude Code、GitHub Copilot、Gemini 或 OpenCode）。当前已配置 OpenCode `2.4.6` 和模型 `opencode-go/deepseek-v4.1-flash`，工作流页面会显示 `Using agent: OpenCode 2.4.6`。许可证尚未激活，因此需要许可证的回归测试生成工作流仍不可执行。

Windows 用户环境变量：

```powershell
[Environment]::SetEnvironmentVariable('DIFFBLUE_AGENTS_PLATFORM', 'opencode', 'User')
[Environment]::SetEnvironmentVariable('DIFFBLUE_AGENTS_OPENCODE_CLI_PATH', "$env:USERPROFILE\.local\bin\opencode.cmd", 'User')
[Environment]::SetEnvironmentVariable('DIFFBLUE_AGENTS_OPENCODE_MODEL', 'opencode-go/deepseek-v4.1-flash', 'User')
```

修改变量后重启 Diffblue 项目服务，或在新的终端重新启动，确保服务进程读取最新配置。

## QAT CLI

- 包：`qat-cli`
- 版本：`0.3.22`
- 可执行命令：`qat`
- 定位：面向 Vue 项目，集成 Vitest、Playwright、Mock、视觉回归和 Lighthouse。

常用命令：

```powershell
qat status
qat setup --dry-run
qat create
qat run -t unit
qat run -t component
qat run -t e2e
```

当前 AI 模型已连通，`qat status` 会使用 `deepseek-v4.1-flash` 发起真实请求。在 `RuoYi-Cloud-Vue3` 中执行 `qat run -t unit` 时，工具会正确报告 `tests/unit/` 不存在并生成 `qat-report.md`；该临时失败报告已在验收后清理。现在可以使用 `qat create` 自动生成测试：

```powershell
qat change
```

该包在 npm 元数据中没有声明仓库地址，并会将源码发送到显式配置的 AI 模型端点。不要配置来源不明的 API 地址，也不要在未授权时向外部模型提交敏感代码。

## OpenCode Desktop 与 OpenCode Go

机器上同时存在两个 OpenCode 运行时：

- OpenCode Desktop CLI `2.4.6`：共享当前 v2 数据库，已连接 OpenCode Go，是通过验证的运行入口。
- npm `opencode-ai@1.19.6`：使用旧的数据库结构，无法打开 Desktop 已升级的数据库。不要用这个 `opencode` 命令连接当前共享数据目录。

Desktop CLI 路径：

```text
%APPDATA%\ai.opencode.desktop\cli\2.4.6-x64\opencode-cli.exe
```

用户级稳定入口 `%USERPROFILE%\.local\bin\opencode.cmd` 会自动选择已安装的最新 Desktop CLI。新打开终端后可以直接运行 `opencode`；旧 npm 包仍可保留，但不会再占用命令入口。

凭据保存在 OpenCode 自己的本地数据库中，不写入仓库。验证凭据和模型：

```powershell
opencode --version
opencode auth list
opencode models
opencode run --archived "Reply with OK only."
```

`auth list` 应同时显示 `OpenCode Go`。Desktop 升级后，如果版本目录变化，需要同步更新 Diffblue 的 CLI 路径和本文档中的命令。

## QAT 转发

OpenCode Go 的聊天接口要求在普通 OpenAI 兼容请求之外携带 `x-opencode-session`。QAT 只发送 Authorization 和 Content-Type，因此直接填写 OpenCode Go 地址会返回 `MissingSessionID`。

`dev/opencode-go-proxy.mjs` 提供只监听 `127.0.0.1` 的本地转发器，为 QAT 请求补充稳定的 session header。密钥保存在 Git 之外的 `%USERPROFILE%\.qat\opencode-go.json`，该文件只允许当前 Windows 用户访问。

启动转发器：

```powershell
node dev/opencode-go-proxy.mjs
```

QAT 配置：

```text
API Key: 留空
API Base URL: http://127.0.0.1:11435/v1
模型名称: deepseek-v4.1-flash
```

验证：

```powershell
qat status
```

当前计划任务 `QAT OpenCode Go Proxy` 已注册为登录时启动，健康检查地址为 `http://127.0.0.1:11435/health`。代理配置更新后，重启计划任务或在当前终端重新启动代理。
