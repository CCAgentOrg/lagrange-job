import type { Message, ProviderConfig } from './types'

/**
 * Call the LLM via the nginx proxy (no CORS).
 * Returns [content, inputTokens, outputTokens].
 */
export async function callLlm(
  messages: Message[],
  apiKey: string,
  provider: ProviderConfig,
): Promise<[string, number, number]> {
  if (provider.id === 'anthropic') {
    return callAnthropic(messages, apiKey)
  }
  return callOpenAiLike(messages, apiKey, provider)
}

async function callOpenAiLike(
  messages: Message[],
  apiKey: string,
  provider: ProviderConfig,
): Promise<[string, number, number]> {
  const path = provider.id === 'openai' ? '/api/openai' : '/api/zen'
  const proxyUrl = `${window.location.origin}${path}/v1/chat/completions`

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 120_000) // 2 min timeout

  try {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        messages,
        max_tokens: 4096,
        temperature: 0.9,
      }),
      signal: controller.signal,
    })

    clearTimeout(timeout)

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText)
      let errMsg = errText
      try {
        const errJson = JSON.parse(errText)
        errMsg = errJson.error?.message || errJson.message || errText
      } catch { /* use raw text */ }
      throw new Error(`API ${res.status}: ${errMsg.slice(0, 200)}`)
    }

    const data = await res.json()
    const content: string = data.choices?.[0]?.message?.content ?? ''
    const usage = data.usage || {}
    return [content, usage.prompt_tokens || 0, usage.completion_tokens || 0]
  } catch (e: any) {
    clearTimeout(timeout)
    if (e.name === 'AbortError') throw new Error('LLM request timed out (120s)')
    throw e
  }
}

async function callAnthropic(
  messages: Message[],
  apiKey: string,
): Promise<[string, number, number]> {
  const system = messages.find(m => m.role === 'system')?.content || ''
  const apiMessages = messages.filter(m => m.role !== 'system').map(m => ({
    role: m.role,
    content: m.content,
  }))

  const proxyUrl = `${window.location.origin}/api/anthropic/v1/messages`

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 120_000)

  try {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        system,
        messages: apiMessages,
        max_tokens: 4096,
        temperature: 0.9,
      }),
      signal: controller.signal,
    })

    clearTimeout(timeout)

    if (!res.ok) {
      const err = await res.text().catch(() => res.statusText)
      throw new Error(`Anthropic ${res.status}: ${err.slice(0, 200)}`)
    }

    const data = await res.json()
    const content: string = data.content
      ?.filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('') ?? ''
    const usage = data.usage || {}
    return [content, usage.input_tokens || 0, usage.output_tokens || 0]
  } catch (e: any) {
    clearTimeout(timeout)
    if (e.name === 'AbortError') throw new Error('LLM request timed out (120s)')
    throw e
  }
}
