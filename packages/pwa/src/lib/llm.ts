import type { Message, ProviderConfig } from './types'

/**
 * Call the LLM from the browser.
 * Returns [content, inputTokens, outputTokens] or throws.
 */
export async function callLlm(
  messages: Message[],
  apiKey: string,
  provider: ProviderConfig,
): Promise<[string, number, number]> {
  if (provider.id === 'anthropic') {
    return callAnthropic(messages, apiKey, provider)
  }
  return callOpenAiLike(messages, apiKey, provider)
}

async function callOpenAiLike(
  messages: Message[],
  apiKey: string,
  provider: ProviderConfig,
): Promise<[string, number, number]> {
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      ...(provider.extraHeaders || {}),
    },
    body: JSON.stringify({
      model: provider.defaultModel,
      messages,
      max_tokens: 4096,
      temperature: 0.9,
    }),
  })

  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText)
    throw new Error(`API ${res.status}: ${err}`)
  }

  const data = await res.json()
  const content: string = data.choices?.[0]?.message?.content ?? ''
  const usage = data.usage || {}
  return [content, usage.prompt_tokens || 0, usage.completion_tokens || 0]
}

async function callAnthropic(
  messages: Message[],
  apiKey: string,
  provider: ProviderConfig,
): Promise<[string, number, number]> {
  const system = messages.find(m => m.role === 'system')?.content || ''
  const apiMessages = messages.filter(m => m.role !== 'system').map(m => ({
    role: m.role,
    content: m.content,
  }))

  const res = await fetch(`${provider.baseUrl}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: provider.defaultModel,
      system,
      messages: apiMessages,
      max_tokens: 4096,
      temperature: 0.9,
    }),
  })

  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText)
    throw new Error(`Anthropic ${res.status}: ${err}`)
  }

  const data = await res.json()
  const content: string = data.content
    ?.filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('') ?? ''
  const usage = data.usage || {}
  return [content, usage.input_tokens || 0, usage.output_tokens || 0]
}
