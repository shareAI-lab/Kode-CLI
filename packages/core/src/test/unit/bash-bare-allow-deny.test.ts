import { beforeEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createDefaultToolPermissionContext } from '#core/types/toolPermissionContext'
import { hasPermissionsToUseTool } from '#core/permissions'
import { BashTool } from '#tools/tools/system/BashTool/BashTool'
import { __resetToolPermissionContextStateForTests } from '#core/utils/toolPermissionContextState'
import { BunShell } from '#runtime/shell'
import { getCwd, setCwd } from '#core/utils/state'
import type { ToolUseContext } from '#core/tooling/Tool'
import type { ToolPermissionContext } from '#core/types/toolPermissionContext'
import { createAssistantMessage } from '#core/utils/messages'

function makeToolUseContext(
  toolPermissionContext: ToolPermissionContext,
): ToolUseContext {
  return {
    abortController: new AbortController(),
    messageId: 'test-message',
    readFileTimestamps: {},
    options: {
      commands: [],
      tools: [],
      verbose: false,
      safeMode: false,
      forkNumber: 0,
      messageLogName: 'test',
      toolPermissionContext,
    },
  }
}

async function check(
  allow: string[],
  deny: string[],
  command: string,
): Promise<Awaited<ReturnType<typeof hasPermissionsToUseTool>>> {
  const toolPermissionContext = createDefaultToolPermissionContext()
  toolPermissionContext.mode = 'default'
  toolPermissionContext.alwaysAllowRules = { localSettings: allow }
  toolPermissionContext.alwaysDenyRules = { localSettings: deny }
  return hasPermissionsToUseTool(
    BashTool,
    { command },
    makeToolUseContext(toolPermissionContext),
    createAssistantMessage(''),
  )
}

describe('bare Bash allow rule', () => {
  let originalCwd: string
  let projectDir: string

  beforeEach(async () => {
    __resetToolPermissionContextStateForTests()
    BunShell.restart()
  })

  test('still honors Bash deny rules', async () => {
    if (process.platform === 'win32') return
    originalCwd = getCwd()
    projectDir = mkdtempSync(join(tmpdir(), 'kode-bare-bash-'))
    await setCwd(projectDir)
    try {
      const denied = await check(['Bash'], ['Bash(touch:*)'], 'touch x')
      expect(denied.result).toBe(false)

      const compound = await check(
        ['Bash'],
        ['Bash(touch:*)'],
        'echo hi && touch x',
      )
      expect(compound.result).toBe(false)

      // Same outcome as the equivalent `Bash(*)` rule.
      const wildcard = await check(['Bash(*)'], ['Bash(touch:*)'], 'touch x')
      expect(wildcard.result).toBe(false)
    } finally {
      await setCwd(originalCwd)
      rmSync(projectDir, { recursive: true, force: true })
    }
  })

  test('still allows commands that no deny rule matches', async () => {
    if (process.platform === 'win32') return
    originalCwd = getCwd()
    projectDir = mkdtempSync(join(tmpdir(), 'kode-bare-bash-'))
    await setCwd(projectDir)
    try {
      expect(await check(['Bash'], ['Bash(touch:*)'], 'ls -la')).toEqual({
        result: true,
      })
      // A bare allow keeps approving commands that would otherwise prompt.
      expect(
        await check(['Bash'], [], 'echo $(whoami) > /tmp/kode-bare-bash'),
      ).toEqual({ result: true })
    } finally {
      await setCwd(originalCwd)
      rmSync(projectDir, { recursive: true, force: true })
    }
  })
})
