import { GenerationOutputSchema } from './test-case.schema';

const output = {
  testCases: [
    {
      title: 'Log in with a valid password',
      module: 'Auth',
      type: 'positive',
      priority: 'high',
      tags: [],
      steps: [
        {
          stepNumber: 1,
          action: 'Submit the login form',
          inputData: 'valid user',
          expectedResult: 'The dashboard opens',
          precondition: '',
        },
      ],
    },
  ],
  coverageSummary: {
    positive: 1,
    negative: 0,
    boundary: 0,
    edgeCase: 0,
    acceptanceCriteriaMapping: { 'AC-1': ['Log in with a valid password'] },
  },
};

describe('GenerationOutputSchema', () => {
  it('accepts model output that maps acceptance criteria to test cases', () => {
    const parsed = GenerationOutputSchema.parse(output);

    expect(parsed.coverageSummary.acceptanceCriteriaMapping).toEqual({
      'AC-1': ['Log in with a valid password'],
    });
  });
});
