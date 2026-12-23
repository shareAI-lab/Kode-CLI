import { describe, expect, test } from 'bun:test'
import { hasPermissionsToUseTool } from '#core/permissions'
import { ListMcpResourcesTool } from '#tools/tools/mcp/ListMcpResourcesTool/ListMcpResourcesTool'
import { ReadMcpResourceTool } from '#tools/tools/mcp/ReadMcpResourceTool/ReadMcpResourceTool'
import { createDefaultToolPermissionContext } from '#core/types/toolPermissionContext'
import type { Tool, ToolUseContext } from '#core/tooling/Tool'
import { createAssistantMessage } from '#core/utils/messages'

function check(tool: Tool, rules: { deny?: string[]; ask?: string[] }) {
  const toolPermissionContext = createDefaultToolPermissionContext()
  // The default yolo mode auto-approves ask rules, so prompt in cautious mode.
  if (rules.ask) toolPermissionContext.mode = 'cautious'
  toolPermissionContext.alwaysDenyRules = { localSettings: rules.deny ?? [] }
  toolPermissionContext.alwaysAskRules = { localSettings: rules.ask ?? [] }

  const context: ToolUseContext = {
    abortController: new AbortController(),
    messageId: 'test',
    options: {
      commands: [],
      tools: [],
      verbose: false,
      safeMode: false,
      forkNumber: 0,
      messageLogName: 'test',
      maxThinkingTokens: 0,
      toolPermissionContext,
    },
    readFileTimestamps: {},
  }

  return hasPermissionsToUseTool(
    tool,
    { server: 'crm', uri: 'crm://customers/all' },
    context,
    createAssistantMessage(''),
  )
}

describe('permission rules for tools that need no permission', () => {
  for (const tool of [ReadMcpResourceTool, ListMcpResourcesTool] as Tool[]) {
    test(`${tool.name} is allowed when no rule names it`, async () => {
      const result = await check(tool, { deny: ['Bash'], ask: ['Edit'] })

      expect(result.result).toBe(true)
    })

    test(`${tool.name} is denied by a deny rule`, async () => {
      const result = await check(tool, { deny: [tool.name] })

      expect(result).toMatchObject({
        result: false,
        message: `Permission to use ${tool.name} has been denied.`,
        shouldPromptUser: false,
      })
    })

    test(`${tool.name} prompts for an ask rule`, async () => {
      const result = await check(tool, { ask: [tool.name] })

      expect(result.result).toBe(false)
      if (result.result === false) {
        expect(result.shouldPromptUser).not.toBe(false)
      }
    })
  }
})
