/**
 * Test case and test step related types
 */

export type TestCaseType = 'positive' | 'negative' | 'boundary' | 'edge_case';
export type TestCaseStatus = 'pending_review' | 'approved' | 'rejected' | 'archived';
export type TestCasePriority = 'high' | 'medium' | 'low';

export interface TestStep {
  id?: string;
  stepNumber: number;
  action: string;
  inputData?: string;
  expectedResult: string;
  precondition?: string;
}

export interface TestCase {
  id: string;
  testCaseId?: string;
  ticketId: string;
  ticketKey: string;
  title: string;
  module: string;
  type: TestCaseType;
  priority: TestCasePriority;
  status: TestCaseStatus;
  description?: string;
  steps: TestStep[];
  tags?: string[];
  testData?: Record<string, unknown>;
  prerequisites?: string[];
  traceabilityLink?: string;
  
  // Token tracking
  inputTokens: number;
  outputTokens: number;
  estimatedCostEur: number;
  
  // Metadata
  generatedByModel: string;
  generatedByProvider: string;
  generationJobId?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  updatedAt: string;
}

export interface TestCaseFilters {
  search?: string;
  module?: string;
  type?: TestCaseType;
  status?: TestCaseStatus;
  priority?: TestCasePriority;
  projectKey?: string;
  storyKey?: string;
  page?: number;
  pageSize?: number;
}

export interface TestCaseUpdatePayload {
  title?: string;
  module?: string;
  priority?: TestCasePriority;
  steps?: TestStep[];
  tags?: string[];
  description?: string;
}

export interface TestCaseApprovalPayload {
  approvalStatus: 'approved' | 'rejected';
  rejectionReason?: string;
}

export interface BulkTestCaseAction {
  testCaseIds: string[];
  action: 'approve' | 'reject' | 'regenerate';
  rejectionReason?: string;
}
