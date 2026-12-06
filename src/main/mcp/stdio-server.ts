/**
 * Minimal MCP (Model Context Protocol) server over stdio.
 * No public network: AI clients spawn this process locally.
 */
import { MCP_TOOL_DEFINITIONS, callLibraryTool } from './library-tools'

const SERVER_INFO = {
  name: 'gujismart',
  version: '1.1.6',
}

type JsonRpcId = string | number | null

interface JsonRpcRequest {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: Record<string, unknown>
}

function writeMessage(payload: unknown, framed: boolean): void {
  const body = JSON.stringify(payload)
  process.stdout.write(framed ? `Content-Length: ${Buffer.byteLength(body, 'utf8')}\r\n\r\n${body}` : body + '\n')
}

/** Also accept newline-delimited JSON (some clients use NDJSON instead of LSP framing). */
function parseIncoming(chunk: string): JsonRpcRequest[] {
  const trimmed = chunk.trim()
  if (!trimmed) return []
  if (trimmed.startsWith('{')) {
    try {
      return [JSON.parse(trimmed) as JsonRpcRequest]
    } catch {
      return []
    }
  }
  return []
}

async function handleRequest(
  message: JsonRpcRequest,
  send: (payload: unknown) => void,
  beforeLibraryTool?: () => Promise<void>,
): Promise<void> {
  const id = message.id ?? null
  const method = String(message.method || '')
  const params = (message.params || {}) as Record<string, unknown>
  function writeResult(id: JsonRpcId, result: unknown): void {
    send({ jsonrpc: '2.0', id, result })
  }
  function writeError(id: JsonRpcId, code: number, message: string): void {
    send({ jsonrpc: '2.0', id, error: { code, message } })
  }

  try {
    if (method === 'initialize') {
      const requested = String(params.protocolVersion || '2024-11-05')
      writeResult(id, {
        // Echo a version clients commonly accept; keep tools-only capability surface.
        protocolVersion: requested || '2024-11-05',
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
        instructions: 'Search the active library with library_search. Read the cited pages with get_page_text before drafting and preserve the document title and page numbers in citations. For classification, read list_library_organization_context and use submit_library_organization to leave a draft for the user to review in the desktop app.',
      })
      return
    }

    if (method === 'notifications/initialized' || method === 'initialized') {
      return
    }

    if (method === 'ping') {
      writeResult(id, {})
      return
    }

    // Some clients probe optional surfaces; answer empty instead of method-not-found.
    if (method === 'resources/list' || method === 'prompts/list' || method === 'resources/templates/list') {
      const key = method.startsWith('resources') ? 'resources' : 'prompts'
      writeResult(id, { [key]: [] })
      return
    }

    if (method === 'tools/list') {
      writeResult(id, {
        tools: MCP_TOOL_DEFINITIONS.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          ...(tool.annotations ? { annotations: tool.annotations } : {}),
        })),
      })
      return
    }

    if (method === 'tools/call') {
      const name = String(params.name || '')
      const args = (params.arguments && typeof params.arguments === 'object'
        ? params.arguments
        : {}) as Record<string, unknown>
      if (MCP_TOOL_DEFINITIONS.some((tool) => tool.name === name)) {
        await beforeLibraryTool?.()
      }
      const result = await callLibraryTool(name, args)
      // Compact JSON (no pretty-print) — AI clients still parse structuredContent;
      // text payload is for models that only read content[].text.
      writeResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result),
          },
        ],
        structuredContent: result,
        isError: Boolean(result && typeof result === 'object' && (result as { ok?: boolean }).ok === false),
      })
      return
    }

    if (id !== undefined && id !== null) {
      writeError(id, -32601, `Method not found: ${method}`)
    }
  } catch (error) {
    if (id !== undefined && id !== null) {
      writeError(id, -32000, error instanceof Error ? error.message : String(error))
    }
  }
}

/**
 * MCP over stdio: supports both Content-Length framing and newline JSON.
 * Returns a Promise that resolves when stdin ends (keeps the process alive).
 */
export function runMcpStdioServer(beforeLibraryTool: () => Promise<void>): Promise<void> {
  // Prevent accidental logging from corrupting the MCP stream.
  const originalLog = console.log
  const originalInfo = console.info
  const originalWarn = console.warn
  console.log = (...args: unknown[]) => {
    process.stderr.write(`${args.map(String).join(' ')}\n`)
  }
  console.info = (...args: unknown[]) => {
    process.stderr.write(`${args.map(String).join(' ')}\n`)
  }
  console.warn = (...args: unknown[]) => {
    process.stderr.write(`${args.map(String).join(' ')}\n`)
  }

  let buffer: Buffer = Buffer.alloc(0)

  const processBuffer = async () => {
    while (true) {
      // LSP-style Content-Length framing
      const nl = buffer.indexOf(0x0a)
      if (nl < 0) return
      const firstLine = buffer.subarray(0, nl).toString('utf8')
      if (/^Content-Length:/i.test(firstLine.trim())) {
        const headerEnd = buffer.indexOf('\r\n\r\n')
        if (headerEnd < 0) return
        const header = buffer.subarray(0, headerEnd).toString('ascii')
        const match = /Content-Length:\s*(\d+)/i.exec(header)
        if (!match) {
          buffer = buffer.slice(headerEnd + 4)
          continue
        }
        const length = Number(match[1])
        const bodyStart = headerEnd + 4
        const bodyEnd = bodyStart + length
        if (buffer.length < bodyEnd) return
        const body = buffer.subarray(bodyStart, bodyEnd).toString('utf8')
        buffer = buffer.slice(bodyEnd)
        try {
          const message = JSON.parse(body) as JsonRpcRequest
          await handleRequest(message, (payload) => writeMessage(payload, true), beforeLibraryTool)
        } catch (error) {
          process.stderr.write(`[gujismart-mcp] bad frame: ${error}\n`)
        }
        continue
      }

      // Stdio MCP sends one UTF-8 message per line.
      buffer = buffer.slice(nl + 1)
      for (const message of parseIncoming(firstLine)) {
        await handleRequest(message, (payload) => writeMessage(payload, false), beforeLibraryTool)
      }
    }
  }

  return new Promise<void>((resolve, reject) => {
    let draining = Promise.resolve()
    let finishing = false
    const onData = (chunk: Buffer): void => {
      if (finishing) return
      draining = draining.then(async () => {
        buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk
        await processBuffer()
      })
      void draining.catch(finish)
    }
    const onSignal = (): void => finish()
    function finish(error?: unknown): void {
      if (finishing) return
      finishing = true
      process.stdin.off('data', onData)
      process.stdin.off('end', finish)
      process.stdin.off('close', finish)
      const cleanup = (): void => {
        process.stdin.off('error', finish)
        process.stdout.off('error', finish)
        process.off('SIGINT', onSignal)
        process.off('SIGTERM', onSignal)
        console.log = originalLog
        console.info = originalInfo
        console.warn = originalWarn
      }
      void draining.then(
        () => { cleanup(); if (error !== undefined) reject(error); else resolve() },
        (cause: unknown) => { cleanup(); reject(cause) },
      )
    }
    process.stdin.on('data', onData)
    process.stdin.resume()
    process.stdin.once('end', finish)
    process.stdin.once('close', finish)
    process.stdin.once('error', finish)
    process.stdout.once('error', finish)
    process.once('SIGINT', onSignal)
    process.once('SIGTERM', onSignal)
    if (process.stdin.readableEnded || process.stdin.destroyed) finish()
    process.stderr.write('[gujismart-mcp] ready (stdio MCP, library tools)\n')
  })
}

/** For regression tests without stdio loop. */
export async function handleMcpJsonRpcForTest(message: JsonRpcRequest): Promise<unknown> {
  let response: unknown
  await handleRequest(message, (payload) => { response = payload })
  return response
}
