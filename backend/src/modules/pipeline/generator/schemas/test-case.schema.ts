import { z } from 'zod';

/**
 * Test Case Zod Schema
 *
 * Validates LLM output structure (per backend.md Section 5.6).
 * Used by GeneratorWorkerProcessor to validate GPT-4o responses.
 */

export const TestStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  action: z.string().min(5),
  inputData: z.string(),
  expectedResult: z.string().min(5),
  precondition: z.string(),
});

export const SingleTestCaseSchema = z.object({
  title: z.string().min(10),
  module: z.string().min(1),
  type: z.enum(['positive', 'negative', 'boundary', 'edge_case']),
  priority: z.enum(['high', 'medium', 'low']),
  tags: z.array(z.string()),
  steps: z.array(TestStepSchema).min(1),
});

export const GenerationOutputSchema = z.object({
  testCases: z.array(SingleTestCaseSchema).min(1),
  coverageSummary: z.object({
    positive: z.number().int().min(0),
    negative: z.number().int().min(0),
    boundary: z.number().int().min(0),
    edgeCase: z.number().int().min(0),
    acceptanceCriteriaMapping: z.record(z.string(), z.any()).optional(),
  }),
});

export type GenerationOutput = z.infer<typeof GenerationOutputSchema>;
export type SingleTestCaseOutput = z.infer<typeof SingleTestCaseSchema>;
export type TestStepOutput = z.infer<typeof TestStepSchema>;
