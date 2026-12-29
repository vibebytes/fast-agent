<div align="center">
  <img src="docs/hero.png?v=5" alt="Fast Agent — 开源版 Muse / Cue / Grok Bot / Dots 随身助理，集成多智能体集群工程团队" width="100%">
  <h1>Fast Agent</h1>
  <p><strong>开源版 Muse / Cue / Grok Bot / Dots 随身助理，更是你随时调遣的百人级多智能体编程与自动化工程团队。</strong></p>

  <p>
    <a href="https://github.com/vibebytes/fast-agent/releases"><img alt="Release" src="https://img.shields.io/github/v/release/vibebytes/fast-agent?label=release&color=blue"></a>
    <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache%202.0-brightgreen"></a>
    <img alt="Platforms" src="https://img.shields.io/badge/platforms-macOS%20%7C%20Linux%20%7C%20Windows%20%7C%20Android%20%7C%20iOS-informational">
    <a href="https://discord.gg/HXeK9QV57"><img alt="Discord" src="https://img.shields.io/badge/Discord-5865F2?logo=discord&logoColor=white"></a>
  </p>

  <p>
    <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
  </p>
</div>

---

**Fast Agent** 重新定义了个人 AI 助理与软件工程范式。它既具备 **Muse / Cue** 般无缝陪伴、跨端随行的随身助理体验，又拥有 **Grok Bot** 般硬核、迅捷与自主的执行力，还具备 **Dots** 般无感常驻、随时在线的智能陪伴；更重要的是，它原生内置了**多智能体集群调度中心**，让你无论在桌面端、终端还是手机上，都能随时指挥一支训练有素的专属 AI 软件工程军团。

> [!IMPORTANT]
> Fast Agent 目前处于**高频活跃开发期**。本机引擎支持直接修改工作区并经审批执行 shell。请注意审阅每一项授权，体验最前沿的 Agentic Coding！

---

## 📖 目录

- [核心亮点](#-核心亮点为什么选择-fast-agent)
- [产品界面一览](#-产品界面一览)
- [极速上手](#-极速上手30-秒开启体验)
- [开发者与贡献指南](#️-开发者与贡献指南)
- [社区与交流](#-社区与交流)
- [许可证与安全](#-许可证与安全)

---

## 🚀 核心亮点：为什么选择 Fast Agent？

### 1. 👥 指挥你的专属 AI 助理军团（多 Agent 编排）
告别单一单薄的 Chatbot。Fast Agent 让你化身指挥官，一键编排专属工程团队：
- **专职角色分工**：在同一个工作区内同时唤醒架构师、核心编码员、自动化测试员与质量核查员。
- **自主协同与博弈**：Agents 之间自动拆解目标、委派子任务、交叉审阅代码，不达验收标准誓不罢休。
- **集群感知工作区**：把远程主机注册为集群节点，会话自动路由到代码所在的那台机器，一支军团可以横跨多台设备。

### 2. 💻 Coding 是一等公民（真落地，非口嗨）
不只是在聊天框里吐出 Markdown 代码块，Fast Agent 深入开发闭环：
- **深度理解与修改**：精准索引代码库、规划变更集（Diff）、原子化修改多文件，并执行真实编译。
- **企业级可信机制**：实时可视化的代码 Diff 审查、可逐次追溯的 Checkpoint 账本，随时一键安全回滚。
- **自我验证闭环**：自动运行单元测试与构建，拦截编译器报错，持续诊断修正直至通过验收。

### 3. 📱 全场景随身（桌面端、移动端、TUI 纯命令行）
- **桌面工作台（Desktop）**：功能完备的重型武器，集成 Diff 审查、项目树、多会话标签与 Agent 拓扑追踪。
- **随身遥控器（Mobile）**：下班通勤、出差在外？掏出手机随时连上工位电脑或云端引擎。随时安排重构任务，实时查看终端日志流，单手滑动点击完成代码合并审批。
- **黑客级终端（TUI）**：超低延迟、极速响应的纯 Unix Bridge 命令行界面，SSH 极客的梦中情端。

### 4. 🔌 可插拔的多引擎生态
按会话自由切换底层执行大脑。Fast Agent 内置高性能自研引擎，并可通过扩展层接入 **DeepSeek DSH** 等第三方引擎。

---

## 📸 产品界面一览

<div align="center">
  <h3>桌面工作台 — 多 Agent 协同、任务看板与可视化 Diff 审查</h3>
  <img src="docs/screenshots/desktop.png" width="90%" alt="Fast 桌面工作台">
</div>

<br/>

<div align="center">
  <h3>移动配套端 — 随身指挥、实时日志流与一键审批流</h3>
  <p align="center">
    <img src="docs/screenshots/mobile1.jpg" width="22%" alt="手机端会话">
    <img src="docs/screenshots/mobile2.jpg" width="22%" alt="手机端设置-浅色">
    <img src="docs/screenshots/mobile3.jpg" width="22%" alt="手机端设置-深色">
    <img src="docs/screenshots/mobile4.jpg" width="22%" alt="手机端主题色板">
  </p>
</div>

<br/>

<div align="center">
  <h3>极速 TUI 终端 — 轻量纯粹，原生 Unix Bridge</h3>
  <img src="docs/screenshots/tui.png" width="90%" alt="Fast TUI 终端">
</div>

---

## ⚡ 极速上手：30 秒开启体验

### 1. 下载开箱即用的安装包

直接前往 [GitHub Releases](https://github.com/vibebytes/fast-agent/releases) 获取各平台构建：

| 平台 | 安装包 | 安装方式 |
| :--- | :--- | :--- |
| **macOS（Apple Silicon）** | `Fast-*-mac-arm64.dmg` | 打开 DMG，运行 `Install Fast.pkg` |
| **macOS（Intel）** | `Fast-*-mac-x64.dmg` | 打开 DMG，运行 `Install Fast.pkg` |
| **Android 手机端** | `fast-mobile-*.apk` | 手机安装 APK，一键与桌面配对 |
| **Linux（x64 / arm64）** | `Fast-*-linux-*.AppImage` | 赋予执行权限 `chmod +x` 后直接运行 |
| **Windows（x64）** | `Fast-*-win-x64.exe` | 运行 NSIS 安装包 *(高频开发中)* |

### 2. 手机随身控制（两步配对）

1. **打开桌面端**：前往 `设置` → `服务器` → 开启 **手机配对**。
2. **手机扫码**：打开 Fast 手机端，点击 **扫码配对** 扫描桌面上的二维码即可瞬间完成连接。
3. *异地或蜂窝网络？* 桌面端一键切换到 **Cloudflare 隧道** Tab，无需公网 IP 和端口映射，手机即可全球随时随地直连工位电脑！*（实验性功能，信任模型见 [SECURITY.md](SECURITY.md)。）*

> [!WARNING]
> 配对 token 属于凭据。请勿将其粘贴到 issue、截图或聊天中。手机丢失等同密钥泄露：请轮换桌面端 token 并解除配对。

---

## 🛠️ 开发者与贡献指南

Fast Agent 采用模块化 Monorepo 架构：包含基于 TypeScript/React 的跨端交互层，以及高并发的多 Agent 调度引擎。

### 仓库代码分层

```text
fast/
  apps/desktop          Electron 桌面应用（Renderer + Bridge IPC 桥）
  apps/tui              fast-cli 纯交互式终端应用
  apps/mobile           Expo React Native 移动端（Android / iOS）
  packages/core         无头核心层：bridge/protocol、bridge/client、session-view、i18n
  packages/web/ui       React 跨端设计系统（仅桌面端使用）
  modules/engine        高性能 Agent 运行时核心（内置开箱即用 JRE）
  extensions/           可扩展插件模块（如 DeepSeek DSH 引擎适配器）
```

完整目录与分层规则见 [doc/structure.md](doc/structure.md)。

### 环境要求

| 依赖 | 推荐版本 | 说明 |
| :--- | :--- | :--- |
| **Node.js** | 20.19+ 或 22 | 运行应用与前端构建 |
| **pnpm** | 9 | 单仓包管理 |
| **JDK** | 17+ | 仅本地组装引擎依赖时需要（`fetch-engine`） |
| **Maven** | 3.x | 仅当需要编译引擎扩展插件时需要 |

官方支持 **macOS** 与 **glibc Linux**。不支持 Alpine / musl，原生 Windows 也不是日常开发路径。Linux 还需要 `node-pty` 的编译工具链（`build-essential`）、Electron 所需的 GTK/NSS，以及 `lsof` / `procps`。

### 我该改哪里

| 如果你要改… | 对应位置 |
| :--- | :--- |
| NDJSON / IPC / daemon 连接 | `packages/core/bridge` |
| Transcript / 审批视图模型 | `packages/core/session-view` |
| 文案 | `packages/core/i18n`（运行 `pnpm check:i18n`） |
| 共享 React 控件 | `packages/web/ui` — 仅桌面端；移动端与 TUI 不得引用 |
| Electron 宿主 | `apps/desktop` |
| 终端 UI | `apps/tui` |
| 手机端 | `apps/mobile` |
| 开发 / 打包入口 | `dev/*.sh`、`build/*.sh`、`scripts/` |

### 本地开发命令

```bash
# 1. 克隆代码并安装依赖
git clone https://github.com/vibebytes/fast-agent.git
cd fast-agent
pnpm install

# 2. 拉取预编译好的引擎二进制文件（增量，本机 OS）
pnpm fetch-engine

# 3. 启动你想调试的客户端
pnpm dev:desktop       # 启动桌面 Electron 应用
pnpm dev:tui           # 启动 TUI 终端客户端
pnpm dev:mobile        # 启动移动端（Expo / Metro）
```

pnpm 会吞掉脚本名后面的参数，额外参数要写在 `--` 后面。

#### `pnpm fetch-engine`

```bash
pnpm fetch-engine -- --clean
pnpm fetch-engine -- --os darwin-arm64
pnpm fetch-engine -- --help
```

| 参数 | 作用 |
| :--- | :--- |
| `--incremental` | 默认。`modules/engine/current/bin/fast-cli` 已存在就跳过 Maven，仍会补齐 `current/jre/` 下的 Temurin 17 JRE |
| `--clean` | `mvn clean package`，然后重写 `current/` 和 JRE。刷新引擎或切换 OS 用这个 |
| `--os <os>` | 目标 OS。与位置参数 `os` 相同：`darwin-arm64`、`darwin-x64`、`linux-x64`、`linux-arm64`、`win32-x64`、`all` |
| `-h`、`--help` | 打印用法 |

不带参数时按本机 OS 做增量拉取。增量模式不核对 `current/` 里已有的 OS；目录是别的系统打出来的，要用 `--clean`。

#### `pnpm dev:desktop`

`pnpm dev:desktop:mock` 就是 `./dev/desktop.sh --mock`。

```bash
pnpm dev:desktop -- --mock
pnpm dev:desktop -- --engine
pnpm dev:desktop -- --stage
```

| 参数 | 作用 |
| :--- | :--- |
| `--mock` | 只跑 UI（`apps/desktop/scripts/dev/mock-engine.mjs`），不启动引擎 |
| `--engine` | 启动前做一次增量 `fetch-engine`。`current/bin/fast-cli` 不存在时也会自动拉 |
| `--stage` | 用本地 agent stage（`sbt cli/Universal/stage`），经 `dev/fast-cli-stage.sh` 启动，不用 Maven 的 `current/` |
| `-h`、`--help` | 打印用法 |
| 其余参数 | 转给 electron-vite。`--` 后面开始算这份列表 |

#### `pnpm dev:tui`

```bash
pnpm dev:tui -- --engine
```

| 参数 | 作用 |
| :--- | :--- |
| `--engine` | 启动前做一次增量 `fetch-engine`。`current/bin/fast-cli` 不存在时也会自动拉 |
| `-h`、`--help` | 打印用法 |
| 其余参数 | 转给 TUI。`--` 后面开始算这份列表 |

#### `pnpm dev:mobile`

不拉取、也不读取 `modules/engine/current`。

```bash
pnpm dev:mobile -- --android
pnpm dev:mobile -- --ios
```

| 参数 | 作用 |
| :--- | :--- |
| `--android` | `expo start --android` |
| `--ios` | `expo start --ios`。`--android` 和 `--ios` 只能选一个 |
| `-h`、`--help` | 打印用法 |
| 其余参数 | 转给 Expo。`--` 后面开始算这份列表 |

### 测试与类型检查

```bash
pnpm test              # 执行单元测试与 E2E 测试套件
pnpm typecheck         # 跨包执行 TypeScript 类型校验
pnpm check:i18n        # 校验国际化文案 key
```

<details>
<summary><b>📦 生产打包构建命令（点击展开）</b></summary>

```bash
# 一键打包全平台产物
pnpm pack

# 分平台单独打包
pnpm pack:desktop                              # 本机操作系统安装包
pnpm pack:desktop -- --clean --os darwin-arm64 # Apple Silicon macOS
pnpm pack:desktop -- --clean --os darwin-x64   # Intel macOS
pnpm pack:desktop -- --clean --os linux-x64    # Linux AppImage
pnpm pack:desktop -- --clean --os linux-arm64  # Linux arm64 AppImage
pnpm pack:desktop -- --clean --os win32-x64    # Windows NSIS
pnpm pack:cli                                  # 独立 fast-cli 压缩包
pnpm pack:cli -- --incremental                 # .fast-os 匹配时复用 current/
pnpm pack:mobile                               # Android APK
```

`pnpm build` 只编译 TypeScript 包，与 `build/*.sh` 不是一回事。桌面端与 CLI 都是单架构打包（非 universal）。打包的增量模式只在 `.fast-os` 匹配时复用 `current/`，不匹配会失败，换 OS 要用 `--clean`。这比 `fetch-engine --incremental` 更严：后者不核对 OS。

**`pnpm pack`**（`./build/all.sh`）用同一次 stage 打 CLI 和桌面端，再打移动端。

| 参数 | 作用 |
| :--- | :--- |
| `--incremental` | 默认。`.fast-os` 匹配时复用 `current/`。移动端收到 `--incremental` |
| `--clean` | `fetch-engine --clean`、重新 stage，并把 `--clean` 传给移动端 |
| `--os <id>` | `darwin-arm64`、`darwin-x64`、`darwin-both`、`linux-x64`、`linux-arm64`、`win32-x64`、`darwin`、`linux`、`windows`。`darwin-both` 会打两份 macOS 包，每次都带 `--clean` |
| `--skip desktop\|cli\|mobile` | 可重复。跳过对应目标。桌面端和 CLI 都跳过时，不会做引擎 stage |
| `-h`、`--help` | 打印用法 |

**`pnpm pack:desktop`**

| 参数 | 作用 |
| :--- | :--- |
| `--incremental` | 默认。`.fast-os` 匹配时复用 `current/`。安装包每次都会重打 |
| `--clean` | `fetch-engine --clean` 并重新 stage |
| `--smoke` | 只检查已有的 `--os` 产物，不拉取、不重打 |
| `--os <id>` | 与 `pnpm pack` 相同，含 `darwin-both` |
| `-h`、`--help` | 打印用法 |

**`pnpm pack:cli`** 写到 `release/cli-<os>`（`release/cli` 指向最近一次打包）。

| 参数 | 作用 |
| :--- | :--- |
| `--incremental` | 默认。`.fast-os` 匹配时复用 `current/` |
| `--clean` | `fetch-engine --clean` 并重新 stage |
| `--os <id>` | 与 `pnpm pack` 相同，含 `darwin-both` |
| `-h`、`--help` | 打印用法 |

**`pnpm pack:mobile`** 打 Android APK，不读引擎目录。没有 Android SDK 或 JDK 时跳过（退出码 0）。

| 参数 | 作用 |
| :--- | :--- |
| `--incremental` | 默认。不做 `expo --clean`，也不做 `gradlew clean` |
| `--clean` | `gradlew clean` 后再 assemble |
| `--prebuild` | 重新生成 `android/`（`expo prebuild --clean`） |
| `--debug` | debug APK（需要 Metro） |
| `--arch <abi>` | `armeabi-v7a`、`arm64-v8a`（默认）、`x86`、`x86_64`、`all` |
| `--os android` | 只支持 `android` |
| `-h`、`--help` | 打印用法 |
</details>

---

## 💬 社区与交流

欢迎加入我们的开源交流群，分享你的 Agent 工作流，或向维护团队直接反馈建议：

<div align="center">
  <table>
    <tr>
      <td align="center">
        <b>官方微信交流群</b><br/><br/>
        <img src="docs/community/weichat.jpg?v=2" width="180" alt="微信群二维码">
      </td>
      <td align="center" width="260">
        <b>Discord 国际社区</b><br/><br/>
        <a href="https://discord.gg/HXeK9QV57">
          <img src="https://img.shields.io/badge/Discord-加入%20Fast%20Agent-5865F2?logo=discord&logoColor=white&style=for-the-badge" alt="加入 Discord">
        </a>
      </td>
    </tr>
  </table>
</div>

---

## 📄 许可证与安全

- **软件协议**：基于 [Apache License 2.0](LICENSE) 开源。
- **参与贡献**：请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)。
- **安全报告**：如发现安全漏洞，请通过 [SECURITY.md](SECURITY.md) 约定渠道进行私下披露。

---

<div align="center">
  <p><b>如果 Fast Agent 对你有帮助，欢迎点一个 ⭐ Star，让更多人发现它。</b></p>
</div>
