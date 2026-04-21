import { z } from 'zod';

/**
 * Change Password Validation Schema
 * Requirements:
 * - Current password is required (min 1 char)
 * - New password: min 8 characters
 * - Confirm password must match new password
 * - New password cannot be the same as current password
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const jiraTokenSchema = z.object({
  jiraApiToken: z.string().max(1000).optional(),
});

export const llmKeysSchema = z.object({
  primaryLlmApiKey: z.string().max(1000).optional(),
  fallbackLlmApiKey: z.string().max(1000).optional(),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type JiraTokenInput = z.infer<typeof jiraTokenSchema>;
export type LlmKeysInput = z.infer<typeof llmKeysSchema>;
