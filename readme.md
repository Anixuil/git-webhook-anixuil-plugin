# koishi-plugin-git-webhook-anixuil-plugin

[![npm](https://img.shields.io/npm/v/koishi-plugin-git-webhook-anixuil-plugin?style=flat-square)](https://www.npmjs.com/package/koishi-plugin-git-webhook-anixuil-plugin)

处理 GitHub/Gitee/GitLab Webhook 事件并将其推送到指定频道的 Koishi 插件。支持通过 AI 对代码提交（Push）进行深度审查。

## ✨ 特性

- **多平台支持**：支持 GitHub, Gitee 和 GitLab 的常用 Webhook 事件。
- **AI 代码审查**：集成 `chatluna` 服务，自动对 GitHub 推送的代码变更进行 AI 分析，提供评分、问题分析和优化建议。
- **安全可靠**：支持 Webhook 秘钥（Secret）验证，确保请求来源安全。
- **灵活配置**：可自定义 Webhook 接收路径、目标频道，并为不同平台配置独立的秘钥和 API Token。
- **健康检查**：内置健康检查接口，方便排查 Webhook 配置问题。

## 📦 安装

1. 在 Koishi 控制面板的插件市场中搜索 `git-webhook-anixuil-plugin` 并安装。
2. 确保已安装并配置好 `chatluna` 插件（如果需要使用 AI 代码审查功能）。

## ⚙️ 配置项

| 配置项 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `path` | string | `/anixuil-webhook` | Webhook 接收路径。 |
| `channelId` | string | (必填) | 消息发送的目标频道 ID。 |
| `secret` | string | - | 全局默认 Webhook 秘钥。 |
| `ai.enabled` | boolean | `false` | 是否开启 AI 代码审查功能。 |
| `ai.model` | dynamic | - | AI 使用的模型（需在 `chatluna` 中配置）。 |
| `ai.prompt` | string | (内置默认) | AI 审查时使用的系统提示词。 |
| `github.enabled` | boolean | `true` | 是否启用 GitHub 支持。 |
| `github.secret` | string | - | GitHub 专用秘钥（覆盖全局配置）。 |
| `github.apiToken` | string | - | GitHub API Token，用于获取代码 Diff 以进行 AI 分析。 |
| `gitee.enabled` | boolean | `true` | 是否启用 Gitee 支持。 |
| `gitlab.enabled` | boolean | `true` | 是否启用 GitLab 支持。 |

## 🚀 使用指南

### 1. 配置 Webhook

在您的代码仓库（GitHub/Gitee/GitLab）设置中，添加 Webhook：

- **Payload URL**: `http://<你的机器人地址>:<端口>/anixuil-webhook`
- **Content type**: `application/json`
- **Secret**: 填写你在插件配置中设置的秘钥。
- **Events**:
    - **GitHub**: 建议选择 `Push`, `Issues`, `Pull Request`, `Star`, `Fork`。
    - **Gitee**: 建议选择 `Push`, `Issue`, `Merge Request`。
    - **GitLab**: 建议选择 `Push`, `Issue`, `Merge Request`。

### 2. AI 代码审查 (可选)

要开启 AI 代码审查功能：

1. 确保 `ai.enabled` 设置为 `true`。
2. 配置 `ai.model` 为您在 `chatluna` 中可用的模型。
3. 对于 GitHub，需要配置 `github.apiToken` (Personal Access Token)，以便插件能够获取代码差异。

### 3. 测试插件

在 Koishi 中使用以下命令测试插件是否正常工作：

- `git-test`: 模拟一个 GitHub Push 事件并触发 AI Review（如果已开启）。

## 📝 支持的事件

- **GitHub**: `push`, `issues`, `pull_request`, `star`, `fork`
- **Gitee**: `Push Hook`, `Issue Hook`, `Merge Request Hook`
- **GitLab**: `Push Hook`, `Issue Hook`, `Merge Request Hook`

## 📄 开源协议

MIT License
