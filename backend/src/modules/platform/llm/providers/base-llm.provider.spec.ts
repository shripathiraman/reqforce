import { z } from 'zod';
import { LLMOptions, LLMResponse, ModelInfo } from '../../../../common/interfaces/llm-provider.interface';
import { BaseLlmProvider } from './base-llm.provider';

/** Stands in for the network call: returns the queued replies in order and records each prompt. */
class ScriptedProvider extends BaseLlmProvider {
  readonly name = 'scripted';
  readonly prompts: string[] = [];

  constructor(private readonly replies: string[]) {
    super('Scripted');
  }

  async generate(prompt: string): Promise<LLMResponse> {
    this.prompts.push(prompt);
    return { content: this.replies.shift() } as LLMResponse;
  }

  getModelInfo(): ModelInfo {
    throw new Error('not used');
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }

  estimateTokens(): number {
    return 0;
  }

  updateApiKey(): void {}
}

const schema = z.object({ step: z.object({ title: z.string() }) });
const options = {} as LLMOptions;

describe('BaseLlmProvider.parse', () => {
  it('tells the model which field was wrong, then accepts the corrected reply', async () => {
    const provider = new ScriptedProvider(['{"step":{"title":42}}', '{"step":{"title":"Log in"}}']);

    const result = await provider.parse('Write a step', schema, options);

    expect(result.data).toEqual({ step: { title: 'Log in' } });
    expect(provider.prompts).toHaveLength(2);
    expect(provider.prompts[1]).toContain('step.title: ');
    expect(provider.prompts[1]).toContain('Original request:\nWrite a step');
  });
});
