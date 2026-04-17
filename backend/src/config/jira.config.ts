import { registerAs } from '@nestjs/config';

export const jiraConfig = registerAs('jira', () => ({
  baseUrl: process.env.JIRA_BASE_URL || '',
  pollIntervalMs: parseInt(process.env.JIRA_POLL_INTERVAL_MS || '120000', 10), // 2 minutes
  pollLookbackMinutes: parseInt(process.env.JIRA_POLL_LOOKBACK_MINUTES || '3', 10),
  maxResultsPerPoll: parseInt(process.env.JIRA_MAX_RESULTS_PER_POLL || '50', 10),
  requestTimeoutMs: parseInt(process.env.JIRA_REQUEST_TIMEOUT_MS || '15000', 10),
}));

export interface JiraConfig {
  baseUrl: string;
  pollIntervalMs: number;
  pollLookbackMinutes: number;
  maxResultsPerPoll: number;
  requestTimeoutMs: number;
}
