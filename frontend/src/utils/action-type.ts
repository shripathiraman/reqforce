const ACTION_TYPE_LABELS: Record<string, string> = {
  parsing: 'Requirement Parsing',
  requirement_scoring: 'Requirement Evaluation',
  generation: 'Test Case Generation',
  test_case_evaluation: 'Test Case Evaluation',
  coverage_analysis: 'Test Case Evaluation',
  chatbot_query: 'Smart Helper',
  chatbot_action: 'Smart Helper',
  chatbot_jira: 'Smart Helper',
};

export function formatActionType(type: string): string {
  return ACTION_TYPE_LABELS[type] ?? type.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
