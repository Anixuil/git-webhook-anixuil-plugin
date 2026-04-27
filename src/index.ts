import { Bot, Context, Schema } from 'koishi'
import { createHmac } from 'crypto'
import * as chatluna from './chatluna'

declare module 'koishi' {
  interface Context {
    server: any
    chatluna: any
  }
}

export const name = 'git-webhook-anixuil-plugin'

export const inject = ['server', 'database', 'chatluna']

export interface Config {
  path: string
  channelIds: string[]
  secret?: string
  debugger?: boolean
  ai?: {
    enabled: boolean
    model?: string
    prompt?: string
  }
  github?: {
    enabled: boolean
    secret?: string
    apiToken?: string
  }
  gitee?: {
    enabled: boolean
    secret?: string
    apiToken?: string
  }
  gitlab?: {
    enabled: boolean
    secret?: string
    apiToken?: string
  }
}

export const Config: Schema<Config> = Schema.object({
  path: Schema.string().default('/anixuil-webhook').description('Webhook 接收路径'),
  channelIds: Schema.array(Schema.string()).required().description('消息发送的目标频道 ID 列表'),
  secret: Schema.string().role('secret').description('全局默认 Webhook 秘钥 (可选)'),
  debugger: Schema.boolean().default(true).description('是否开启详细健康日志'),
  ai: Schema.object({
    enabled: Schema.boolean().default(false).description('是否开启 AI 代码分析'),
    model: Schema.dynamic('model').description('使用的模型'),
    prompt: Schema.string().role('textarea').default(`
      你是一个高级代码审查专家。请根据提供的代码变更（Diff）和提交信息（Commits），进行深度的代码审查。

请严格按照以下格式输出(注意不要用markdown的形式，用纯文本的形式，但是要注意布局排版)：

📝 更改概述
(谁提交的，什么时间点提交的，以及简要描述本次更改的主要内容和目的)

📊 更改评分
(分值 0-10，并简述理由)

🔍 问题分析
(分值 0-10，分支越高代表问题越严重，列出发现的潜在 Bug、性能问题、安全隐患或代码风格问题。如果没有，请说明“未发现明显问题”。)

💡 优化建议
(针对发现的问题或可改进的代码，提供具体的优化建议或代码片段。)

🏁 总结
(分值 0-10，结合之前的内容以及分值，对本次代码提交的整体进行评分和评价)

注意：请保持回答简洁专业，直接输出内容，不要包含额外的解释。
`).description('系统提示词'),
  }).description('AI 设置'),
  github: Schema.object({
    enabled: Schema.boolean().default(true).description('是否启用 GitHub 支持'),
    secret: Schema.string().role('secret').description('GitHub 专用秘钥 (覆盖全局)'),
    apiToken: Schema.string().role('secret').description('GitHub API Token (用于获取代码 diff)'),
  }).description('GitHub 设置'),
  gitee: Schema.object({
    enabled: Schema.boolean().default(true).description('是否启用 Gitee 支持'),
    secret: Schema.string().role('secret').description('Gitee 专用秘钥 (覆盖全局)'),
    apiToken: Schema.string().role('secret').description('Gitee API Token (用于获取代码 diff)'),
  }).description('Gitee 设置'),
  gitlab: Schema.object({
    enabled: Schema.boolean().default(true).description('是否启用 GitLab 支持'),
    secret: Schema.string().role('secret').description('GitLab 专用秘钥 (覆盖全局)'),
    apiToken: Schema.string().role('secret').description('GitLab API Token (用于获取代码 diff)'),
  }).description('GitLab 设置'),
})

export function apply(ctx: Context, config: Config) {
  ctx.plugin(chatluna)
  const logger = ctx.logger(name)
  if (config.debugger) logger.info(`Webhook 插件已就绪，监听路径: ${config.path}`)

  // 注册 POST 路由处理 Webhook
  ctx.server.post(config.path, async (koaCtx: any, next: any) => {
    if (config.debugger) logger.info(`收到 POST 请求: ${koaCtx.path}`)
    try {
      await handleWebhook(koaCtx, config, logger, ctx)
    } catch (error) {
      logger.error('Webhook 处理出错:', error)
      koaCtx.status = 500
      koaCtx.body = 'Internal server error'
    }
  })

  // 注册 GET 路由用于健康检查
  ctx.server.get(config.path, (koaCtx: any, next: any) => {
    if (config.debugger) logger.info(`收到 GET 请求: ${koaCtx.path}`)
    koaCtx.body = 'Webhook plugin is working!'
  })

  // 注册测试命令
  ctx.command('git-test', '模拟 GitHub Push 事件测试 AI Review')
    .action(async ({ session }) => {
      const mockPayload = {
        repository: {
          full_name: 'anixuil/test-repo',
          html_url: 'https://github.com/anixuil/test-repo',
          url: 'https://api.github.com/repos/anixuil/test-repo'
        },
        sender: {
          login: 'test-developer'
        },
        commits: [
          {
            message: 'feat: 优化 AI Review 输出格式\n\n提升了代码审查的可读性，增加了评分和总结模块。',
            author: { name: 'test-developer' }
          }
        ],
        ref: 'refs/heads/main',
        compare: 'https://github.com/anixuil/test-repo/compare/old...new',
        before: 'old-sha',
        after: 'new-sha'
      }

      const mockDiff = `diff --git a/src/index.ts b/src/index.ts
index 1234567..890abcd 100644
--- a/src/index.ts
+++ b/src/index.ts
@@ -45,1 +45,10 @@
-    prompt: Schema.string().default('你是一个代码审查专家。'),
+    prompt: Schema.string().default(\`你是一个高级代码审查专家... (此处省略)\`),
+    // 新增评分逻辑
+    score: true,
`

      let message = `[Test Mode] 模拟推送事件中...\n`
      const eventMsg = await handleGithubEvent(ctx, config, 'push', mockPayload)
      message += eventMsg

      if (config.ai?.enabled) {
        message += '\n\n'
        try {
          const analysis = await analyzeCode(ctx, config, mockDiff, mockPayload.commits)
          if (analysis) {
            message += `\n\n[AI Review (Mocked)]\n${analysis}`
          }
        } catch (err) {
          message += `\n\nAI 分析失败: ${err.message}\n${err.stack}`
        }
      }

      const parts = splitMessage(message)
      for (const part of parts) {
        await session.send(part)
      }
      return
    })
}

function splitMessage(message: string): string[] {
  const headers = [
    '### 📝 更改概述',
    '### 📊 更改评分',
    '### 🔍 问题分析',
    '### 💡 优化建议',
    '### 🏁 总结'
  ]

  const parts: string[] = []
  let currentMessage = message

  // 找到所有存在在消息中的标题及其位置
  const foundHeaders: { header: string; index: number }[] = []
  for (const header of headers) {
    const index = currentMessage.indexOf(header)
    if (index !== -1) {
      foundHeaders.push({ header, index })
    }
  }

  // 按位置排序
  foundHeaders.sort((a, b) => a.index - b.index)

  if (foundHeaders.length === 0) {
    return [message]
  }

  // 第一部分：从开头到第一个标题之前
  const firstPart = currentMessage.substring(0, foundHeaders[0].index).trim()
  if (firstPart) {
    parts.push(firstPart)
  }

  // 后续部分：从一个标题到下一个标题之前
  for (let i = 0; i < foundHeaders.length; i++) {
    const start = foundHeaders[i].index
    const end = i + 1 < foundHeaders.length ? foundHeaders[i + 1].index : currentMessage.length
    const part = currentMessage.substring(start, end).trim()
    if (part) {
      parts.push(part)
    }
  }

  return parts
}

async function handleWebhook(koaCtx: any, config: Config, logger: any, ctx: Context) {
  if (config.debugger) logger.info(`[Health Check] 收到 Webhook 请求，正在处理...`)
  const payload = koaCtx.request.body
  const headers = koaCtx.headers

  if (config.debugger) {
    logger.info(`[Debug] Payload: ${JSON.stringify(payload, null, 2)}`)
    logger.info(`[Debug] Headers: ${JSON.stringify(headers, null, 2)}`)
  }

  if (!payload) {
    logger.warn(`收到来自 ${koaCtx.ip} 的空 Webhook 请求 (可能缺少 BodyParser)`)
    koaCtx.status = 400
    koaCtx.body = 'Missing payload'
    return
  }

  // 识别来源
  const source = headers['x-github-event'] ? 'github' :
    headers['x-gitee-event'] ? 'gitee' :
      headers['x-gitlab-event'] ? 'gitlab' : 'unknown'

  if (config.debugger) logger.info(`[Health Check] 识别到请求来源: ${source}`)

  if (source === 'unknown') {
    koaCtx.status = 400
    koaCtx.body = 'Unknown webhook source'
    return
  }

  // 检查是否启用
  if (!(config as any)[source]?.enabled) {
    koaCtx.status = 403
    koaCtx.body = `${source} webhook is disabled`
    return
  }

  // 获取对应的 Secret
  const secret = (config as any)[source]?.secret || config.secret

  // 签名验证
  if (secret) {
    if (config.debugger) logger.info(`[Health Check] 正在进行签名验证 (${source})...`)
    if (source === 'github') {
      const signature = headers['x-hub-signature-256']
      if (!signature) {
        koaCtx.status = 403
        koaCtx.body = 'Missing signature'
        return
      }
      const hmac = createHmac('sha256', secret)
      const digest = 'sha256=' + hmac.update(JSON.stringify(payload)).digest('hex')
      if (signature !== digest) {
        koaCtx.status = 403
        koaCtx.body = 'Invalid signature'
        return
      }
    } else if (source === 'gitee') {
      const token = headers['x-gitee-token']
      if (token !== secret) {
        if (payload.password !== secret) {
          koaCtx.status = 403
          koaCtx.body = 'Invalid token'
          return
        }
      }
    } else if (source === 'gitlab') {
      const token = headers['x-gitlab-token']
      if (token !== secret) {
        koaCtx.status = 403
        koaCtx.body = 'Invalid token'
        return
      }
    }
    if (config.debugger) logger.info(`[Health Check] 签名验证通过`)
  }

  // 解析事件并生成消息
  let message = ''
  try {
    if (source === 'github') {
      const event = headers['x-github-event']
      if (config.debugger) logger.info(`[Health Check] 正在处理 GitHub 事件: ${event}`)
      message = await handleGithubEvent(ctx, config, event, payload)
    } else if (source === 'gitee') {
      const event = headers['x-gitee-event']
      if (config.debugger) logger.info(`[Health Check] 正在处理 Gitee 事件: ${event}`)
      message = await handleGiteeEvent(ctx, config, event, payload)
    } else if (source === 'gitlab') {
      const event = headers['x-gitlab-event']
      if (config.debugger) logger.info(`[Health Check] 正在处理 GitLab 事件: ${event}`)
      message = await handleGitlabEvent(ctx, config, event, payload)
    }

    if (message) {
      if (config.debugger) logger.info(`[Health Check] 消息生成成功，准备发送到频道: ${config.channelIds.join(', ')}`)
      const parts = splitMessage(message)
      if (config.debugger) logger.info(`[Health Check] 消息已切分为 ${parts.length} 部分`)

      for (const channelId of config.channelIds) {
        for (let i = 0; i < parts.length; i++) {
          if (config.debugger) logger.info(`[Health Check] 正在发送到 ${channelId} 第 ${i + 1}/${parts.length} 部分消息...`)
          await ctx.bots[0].sendMessage(channelId, parts[i])
        }
      }

      if (config.debugger) logger.info(`[Health Check] 所有消息部分已成功发送到所有频道`)
      koaCtx.status = 200
      koaCtx.body = 'Success'
    } else {
      if (config.debugger) logger.info(`[Health Check] 事件已忽略，无消息生成`)
      koaCtx.status = 200
      koaCtx.body = 'Event ignored'
    }
  } catch (err) {
    logger.error('处理 Webhook 时出错:', err)
    koaCtx.status = 500
    koaCtx.body = 'Internal Error'
  }
}

async function handleGithubEvent(ctx: Context, config: Config, event: string | string[], payload: any): Promise<string> {
  if (Array.isArray(event)) event = event[0]
  const repo = payload.repository?.full_name
  const sender = payload.sender?.login
  const url = payload.repository?.html_url

  switch (event) {
    case 'push': {
      const commits = payload.commits || []
      if (commits.length === 0) return ''
      const commitList = commits.map((c: any) => `  - ${c.message.split('\n')[0]} (${c.author.name})`).join('\n')
      const branch = payload.ref.replace('refs/heads/', '')
      let msg = `[GitHub] ${sender} 推送了 ${commits.length} 个提交到 ${repo} (${branch})\n${commitList}\n查看: ${payload.compare}`

      if (config.ai?.enabled) {
        try {
          if (config.debugger) ctx.logger('git-webhook').info('[Health Check] 正在获取 GitHub Diff...')
          const diff = await fetchGithubDiff(ctx, config, payload)
          if (diff) {
            if (config.debugger) ctx.logger('git-webhook').info('[Health Check] Diff 获取成功，正在进行 AI 代码分析...')
            const analysis = await analyzeCode(ctx, config, diff, commits)
            if (analysis) {
              if (config.debugger) ctx.logger('git-webhook').info('[Health Check] AI 分析完成')
              msg += `\n\n[AI Review]\n${analysis}`
            }
          } else {
            if (config.debugger) ctx.logger('git-webhook').info('[Health Check] 未获取到 Diff，跳过 AI 分析')
          }
        } catch (err) {
          ctx.logger('git-webhook').warn('AI analysis failed:', err)
        }
      }

      return msg
    }
    case 'issues': {
      const issue = payload.issue
      return `[GitHub] ${sender} ${payload.action} 了 Issue #${issue.number}\n标题: ${issue.title}\n查看: ${issue.html_url}`
    }
    case 'pull_request': {
      const pr = payload.pull_request
      return `[GitHub] ${sender} ${payload.action} 了 PR #${pr.number}\n标题: ${pr.title}\n源分支: ${pr.head.ref} -> 目标分支: ${pr.base.ref}\n查看: ${pr.html_url}`
    }
    case 'star': {
      if (payload.action === 'created') {
        return `[GitHub] ${sender} 给 ${repo} 点了 Star ⭐️\n当前 Star 数: ${payload.repository.stargazers_count}`
      }
      return ''
    }
    case 'fork': {
      return `[GitHub] ${sender} Fork 了 ${repo} 到 ${payload.forkee.full_name}`
    }
    default:
      return ''
  }
}

async function handleGiteeEvent(ctx: Context, config: Config, event: string | string[], payload: any): Promise<string> {
  if (Array.isArray(event)) event = event[0]

  const repo = payload.repository?.full_name || payload.project?.path_with_namespace
  const sender = payload.sender?.name || payload.user_name || payload.pusher?.name
  const url = payload.repository?.html_url || payload.project?.web_url

  switch (event) {
    case 'Push Hook': {
      const commits = payload.commits || []
      if (commits.length === 0) return ''
      const commitList = commits.map((c: any) => `  - ${c.message.split('\n')[0]} (${c.author.name})`).join('\n')
      const branch = payload.ref.replace('refs/heads/', '')
      return `[Gitee] ${sender} 推送了 ${commits.length} 个提交到 ${repo} (${branch})\n${commitList}\n查看: ${payload.compare}`
    }
    case 'Issue Hook': {
      const issue = payload.issue
      return `[Gitee] ${sender} ${payload.action} 了 Issue #${issue.number}\n标题: ${issue.title}\n查看: ${issue.html_url}`
    }
    case 'Merge Request Hook': {
      const pr = payload.pull_request || payload.merge_request
      return `[Gitee] ${sender} ${payload.action} 了 PR #${pr.number}\n标题: ${pr.title}\n源分支: ${pr.source_branch} -> 目标分支: ${pr.target_branch}\n查看: ${pr.html_url}`
    }
    default:
      return ''
  }
}

async function handleGitlabEvent(ctx: Context, config: Config, event: string | string[], payload: any): Promise<string> {
  if (Array.isArray(event)) event = event[0]

  const repo = payload.project?.path_with_namespace
  const sender = payload.user_name || payload.user?.name
  const url = payload.project?.web_url

  switch (event) {
    case 'Push Hook': {
      const commits = payload.commits || []
      if (commits.length === 0) return ''
      const commitList = commits.map((c: any) => `  - ${c.message.split('\n')[0]} (${c.author.name})`).join('\n')
      const branch = payload.ref.replace('refs/heads/', '')
      return `[GitLab] ${sender} 推送了 ${commits.length} 个提交到 ${repo} (${branch})\n${commitList}`
    }
    case 'Issue Hook': {
      const attr = payload.object_attributes
      return `[GitLab] ${sender} ${attr.action} 了 Issue #${attr.id}\n标题: ${attr.title}\n查看: ${attr.url}`
    }
    case 'Merge Request Hook': {
      const attr = payload.object_attributes
      return `[GitLab] ${sender} ${attr.action} 了 MR #${attr.iid}\n标题: ${attr.title}\n源分支: ${attr.source_branch} -> 目标分支: ${attr.target_branch}\n查看: ${attr.url}`
    }
    default:
      return ''
  }
}

async function fetchGithubDiff(ctx: Context, config: Config, payload: any): Promise<string | null> {
  const logger = ctx.logger('git-webhook')
  try {
    const repoUrl = payload.repository?.url // e.g. https://api.github.com/repos/owner/repo
    const before = payload.before
    const after = payload.after

    if (config.debugger) {
      logger.info(`[Debug Diff] repoUrl: ${repoUrl}, before: ${before}, after: ${after}`)
    }

    // Skip if missing info or new branch/tag (zeros)
    if (!repoUrl || !before || !after || /^0+$/.test(before) || /^0+$/.test(after)) {
      if (config.debugger) logger.info(`[Debug Diff] 跳过获取 Diff: 参数不完整或为新分支/标签`)
      return null
    }

    const compareUrl = `${repoUrl}/compare/${before}...${after}`
    const headers: any = {
      'Accept': 'application/vnd.github.v3.diff',
      'User-Agent': 'Koishi-Plugin'
    }

    // Add token if configured
    if (config.github?.apiToken) {
      headers['Authorization'] = `token ${config.github.apiToken}`
    }

    if (config.debugger) {
      logger.info(`[Debug Diff] 正在请求 Diff: ${compareUrl}`)
      logger.info(`[Debug Diff] Headers: ${JSON.stringify(headers)}`)
    }

    const diff = await ctx.http.get(compareUrl, { headers, responseType: 'text' })
    
    if (config.debugger) {
      logger.info(`[Debug Diff] Diff 获取成功，长度: ${diff.length}`)
    }
    
    return diff
  } catch (e) {
    if (config.debugger) {
      logger.error(`[Debug Diff] 获取 Diff 失败:`, e)
      if (e.response) {
        logger.error(`[Debug Diff] 错误状态码: ${e.response.status}`)
        logger.error(`[Debug Diff] 错误内容: ${JSON.stringify(e.response.data)}`)
      }
    }
    return null
  }
}

async function analyzeCode(ctx: Context, config: Config, diff: string, commits: any[]): Promise<string | null> {
  if (!config.ai?.model) {
    return null
  }

  const commitMessages = commits.map((c: any) => c.message).join('\n---\n')
  const defaultPrompt = `你是一个高级代码审查专家。请根据提供的代码变更（Diff）和提交信息（Commits），进行深度的代码审查。

请严格按照以下格式输出：

### 📝 更改概述
(简要描述本次更改的主要内容和目的)

### 📊 更改评分
(分值 0-10，并简述理由)

### 🔍 问题分析
(列出发现的潜在 Bug、性能问题、安全隐患或代码风格问题。如果没有，请说明“未发现明显问题”。)

### 💡 优化建议
(针对发现的问题或可改进的代码，提供具体的优化建议或代码片段。)

### 🏁 总结
(对本次代码提交的整体评价)

注意：请保持回答简洁专业，直接输出内容，不要包含额外的解释。`

  const prompt = config.ai.prompt || defaultPrompt

  // Truncate diff if too long
  const MAX_DIFF_LENGTH = 15000
  const truncatedDiff = diff.length > MAX_DIFF_LENGTH ? diff.substring(0, MAX_DIFF_LENGTH) + '\n...(truncated)' : diff

  try {
    if (config.debugger) ctx.logger('git-webhook').info(`[Health Check] 正在创建 AI 模型: ${config.ai.model}`)
    const modelRef = await ctx.chatluna.createChatModel(config.ai.model)
    const model = modelRef?.value

    if (!model) {
      ctx.logger('git-webhook').warn(`Failed to create chat model: ${config.ai.model}`)
      return null
    }

    if (config.debugger) ctx.logger('git-webhook').info('[Health Check] AI 模型创建成功，正在调用模型接口...')
    const response = await model.invoke([
      { role: 'system', content: prompt },
      { role: 'user', content: `Commit Messages:\n${commitMessages}\n\nCode Changes (Diff):\n${truncatedDiff}` }
    ])

    if (config.debugger) ctx.logger('git-webhook').info('[Health Check] AI 模型响应成功')
    return response.content.toString()
  } catch (e) {
    ctx.logger('git-webhook').warn('AI analysis failed:', e)
    return null
  }
}

