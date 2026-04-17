/**
 * Feature Flags Types and Configuration
 */

export type FeatureFlagKey =
  | 'advanced_filters'
  | 'floating_chatbot'
  | 'ticket_detail_drawer'
  | 'export_templates'
  | 'test_case_editor_tiptap'
  | 'mobile_navigation'
  | 'budget_alerts'
  | 'webhook_integration'
  | 'custom_fields'
  | 'bulk_operations'
  | 'ai_suggestions'
  | 'dark_mode';

export interface FeatureFlag {
  key: FeatureFlagKey;
  name: string;
  description: string;
  enabled: boolean;
  rollout?: number; // Percentage of users that have access (0-100)
  category: 'core' | 'optimization' | 'experimental' | 'beta';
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
    rollout: 100,
    category: 'core',
  },
  floating_chatbot: {
    key: 'floating_chatbot',
    name: 'Floating Chatbot Widget',
    description: 'Enable the floating chatbot widget on all pages',
    enabled: true,
    rollout: 100,
    category: 'core',
  },
  ticket_detail_drawer: {
    key: 'ticket_detail_drawer',
    name: 'Ticket Detail Drawer',
    description: 'Show detailed ticket information in a side drawer',
    enabled: true,
    rollout: 100,
    category: 'core',
  },
  export_templates: {
    key: 'export_templates',
    name: 'Export Templates',
    description: 'Save and reuse export configurations',
    enabled: true,
    rollout: 100,
    category: 'optimization',
  },
  test_case_editor_tiptap: {
    key: 'test_case_editor_tiptap',
    name: 'Advanced Test Case Editor',
    description: 'Use rich text editor (Tiptap) for test case descriptions',
    enabled: true,
    rollout: 100,
    category: 'core',
  },
  mobile_navigation: {
    key: 'mobile_navigation',
    name: 'Mobile Navigation Drawer',
    description: 'Responsive navigation menu for mobile devices',
    enabled: true,
    rollout: 100,
    category: 'core',
  },
  budget_alerts: {
    key: 'budget_alerts',
    name: 'Budget Alerts',
    description: 'Alert users when approaching budget limits',
    enabled: true,
    rollout: 100,
    category: 'optimization',
  },
  webhook_integration: {
    key: 'webhook_integration',
    name: 'Webhook Integration',
    description: 'Allow custom webhooks for external integrations',
    enabled: false,
    rollout: 50,
    category: 'beta',
  },
  custom_fields: {
    key: 'custom_fields',
    name: 'Custom Fields',
    description: 'Create and manage custom test case fields',
    enabled: false,
    rollout: 25,
    category: 'experimental',
  },
  bulk_operations: {
    key: 'bulk_operations',
    name: 'Bulk Operations',
    description: 'Perform bulk actions on multiple test cases',
    enabled: true,
    rollout: 100,
    category: 'core',
  },
  ai_suggestions: {
    key: 'ai_suggestions',
    name: 'AI Suggestions',
    description: 'Show AI-powered suggestions for test cases',
    enabled: true,
    rollout: 100,
    category: 'optimization',
  },
  dark_mode: {
    key: 'dark_mode',
    name: 'Dark Mode',
    description: 'Enable dark mode theme support',
    enabled: true,
    rollout: 100,
    category: 'core',
  },
};
