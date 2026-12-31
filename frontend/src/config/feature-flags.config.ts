/**
 * Feature Flags Types and Configuration
 */

export type FeatureFlagKey =
  | 'advanced_filters'
  | 'ticket_detail_drawer'
  | 'export_templates'
  | 'test_case_editor_tiptap'
  | 'mobile_navigation'
  | 'budget_alerts'
  | 'bulk_operations'
  | 'ai_suggestions'
  | 'dark_mode';

export interface FeatureFlag {
  key: FeatureFlagKey;
  name: string;
  description: string;
  enabled: boolean;
  category: 'core' | 'optimization';
}

export interface FeatureFlagsConfig {
  flags: Record<FeatureFlagKey, FeatureFlag>;
  lastUpdated: string;
}

export const DEFAULT_FEATURE_FLAGS: Record<FeatureFlagKey, FeatureFlag> = {
  advanced_filters: {
    key: 'advanced_filters',
    name: 'Advanced Filters',
    description: 'Show advanced filtering options in exports and test cases',
    enabled: true,
    category: 'core',
  },
  ticket_detail_drawer: {
    key: 'ticket_detail_drawer',
    name: 'Ticket Detail Drawer',
    description: 'Show detailed ticket information in a side drawer',
    enabled: true,
    category: 'core',
  },
  export_templates: {
    key: 'export_templates',
    name: 'Export Templates',
    description: 'Save and reuse export configurations',
    enabled: true,
    category: 'optimization',
  },
  test_case_editor_tiptap: {
    key: 'test_case_editor_tiptap',
    name: 'Advanced Test Case Editor',
    description: 'Use rich text editor (Tiptap) for test case descriptions',
    enabled: true,
    category: 'core',
  },
  mobile_navigation: {
    key: 'mobile_navigation',
    name: 'Mobile Navigation Drawer',
    description: 'Responsive navigation menu for mobile devices',
    enabled: true,
    category: 'core',
  },
  budget_alerts: {
    key: 'budget_alerts',
    name: 'Budget Alerts',
    description: 'Alert users when approaching budget limits',
    enabled: true,
    category: 'optimization',
  },
  bulk_operations: {
    key: 'bulk_operations',
    name: 'Bulk Operations',
    description: 'Perform bulk actions on multiple test cases',
    enabled: true,
    category: 'core',
  },
  ai_suggestions: {
    key: 'ai_suggestions',
    name: 'AI Suggestions',
    description: 'Show AI-powered suggestions for test cases',
    enabled: true,
    category: 'optimization',
  },
  dark_mode: {
    key: 'dark_mode',
    name: 'Dark Mode',
    description: 'Enable dark mode theme support',
    enabled: true,
    category: 'core',
  },
};
