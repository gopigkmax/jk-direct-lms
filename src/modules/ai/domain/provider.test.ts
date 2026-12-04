import { describe, expect, it } from 'vitest'
import { azureOpenAiBaseUrl, pickAiProvider } from './provider'

describe('pickAiProvider', () => {
  it('prefers Azure when both its endpoint and deployment are set', () => {
    expect(pickAiProvider({ azureEndpoint: 'https://x.openai.azure.com/', azureDeployment: 'gpt', openAiKey: 'sk' })).toBe('azure')
  })
  it('needs both Azure values; one alone falls back', () => {
    expect(pickAiProvider({ azureEndpoint: 'https://x.openai.azure.com/', azureDeployment: undefined, openAiKey: 'sk' })).toBe('openai')
    expect(pickAiProvider({ azureEndpoint: undefined, azureDeployment: 'gpt', openAiKey: undefined })).toBe('none')
  })
  it('is off with nothing set (empty counts as unset)', () => {
    expect(pickAiProvider({ azureEndpoint: '', azureDeployment: '', openAiKey: '' })).toBe('none')
  })
})

describe('azureOpenAiBaseUrl', () => {
  it('adds the v1 path to the portal endpoint', () => {
    expect(azureOpenAiBaseUrl('https://jk.openai.azure.com/')).toBe('https://jk.openai.azure.com/openai/v1/')
    expect(azureOpenAiBaseUrl('https://jk.openai.azure.com')).toBe('https://jk.openai.azure.com/openai/v1/')
  })
  it('does not double a path already there', () => {
    expect(azureOpenAiBaseUrl('https://jk.openai.azure.com/openai/v1/')).toBe('https://jk.openai.azure.com/openai/v1/')
    expect(azureOpenAiBaseUrl('https://jk.openai.azure.com/openai')).toBe('https://jk.openai.azure.com/openai/v1/')
  })
})
