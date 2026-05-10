import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenTrackerService } from './token-tracker.service';
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { Inject, forwardRef } from '@nestjs/common';
import type { BudgetSettings } from '../../../common/interfaces/budget-settings.interface';

/**
 * Budget Manager Service
 *
 * Enforces budget constraints before every LLM call (per backend.md Section 5.4).
 *
 * Controls:
 * - Monthly total budget (default €25)
 * - Per-purpose allocation (generation 40%, chatbot 40%, parsing 20%)
 * - Per-user daily limits (qa_tester €1, qa_lead €2, admin €5)
 * - Alert thresholds (50%, 80%, 95%)
 * - Exhaustion behavior: hard_stop or fallback_to_groq
 */
export interface BudgetCheckResult {
  allowed: boolean;
  remainingBudget: number;
  monthlyUsed: number;
  monthlyLimit: number;
  userDailyUsed: number;
  userDailyLimit: number;
  usagePercentage: number;
  shouldFallback: boolean;
  reason?: string;
}

@Injectable()
export class BudgetManagerService {
  private readonly logger = new Logger(BudgetManagerService.name);
  private alertedThresholds = new Set<number>();

  constructor(
    @Inject(forwardRef(() => TokenTrackerService))
    private readonly tokenTracker: TokenTrackerService,
    @Inject(forwardRef(() => SettingsService))
    private readonly settingsService: SettingsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private normalizeBudgetSettings(rawSettings: any): BudgetSettings {
    return {
      monthlyLimit: Number(rawSettings?.monthlyBudgetEur ?? rawSettings?.monthlyBudgetEuro ?? 25),
      alertThreshold: Number(rawSettings?.alertThresholdPercent ?? 80),
      allocations: {
        generation: Number(rawSettings?.allocation?.generation ?? 40),
        chatbot: Number(rawSettings?.allocation?.chatbot ?? 40),
        parsing: Number(rawSettings?.allocation?.parsing ?? 20),
      },
    };
  }

  /**
   * Check if a user has sufficient budget for an LLM call.
   *
   * Per backend.md Section 5.5:
   * 1. Check total monthly budget
   * 2. Check per-user daily limit
   * 3. Check per-purpose allocation
   * 4. Return allowed/denied with fallback recommendation
   */
  async checkBudget(
    userId: string,
    userRole: string,
    purpose: 'generation' | 'chatbot' | 'parsing',
    estimatedCost: number,
  ): Promise<BudgetCheckResult> {
    const rawSettings = await this.settingsService.getBudgetSettings();
    const settings = this.normalizeBudgetSettings(rawSettings);
    const monthlyLimit = settings.monthlyLimit;
    const monthlyUsed = await this.tokenTracker.getMonthlyTotalCost();
    const remainingBudget = monthlyLimit - monthlyUsed;
    const usagePercentage = (monthlyUsed / monthlyLimit) * 100;

    // Check alert thresholds
    await this.checkAlertThresholds(usagePercentage, userId);

    // Check monthly budget
    if (remainingBudget < estimatedCost) {
      const exhaustionBehavior = rawSettings.exhaustionBehavior || 'fallback_to_groq';

      if (exhaustionBehavior === 'hard_stop') {
        this.logger.warn({
          message: 'Budget exhausted — hard stop',
          userId,
          monthlyUsed,
          monthlyLimit,
        });

        return {
          allowed: false,
          remainingBudget,
          monthlyUsed,
          monthlyLimit,
          userDailyUsed: 0,
          userDailyLimit: 0,
          usagePercentage,
          shouldFallback: false,
          reason: 'Monthly budget exhausted. Contact admin to increase budget.',
        };
      }

      // fallback_to_groq — allow but signal fallback
      this.logger.warn({
        message: 'Budget exhausted — falling back to secondary provider',
        userId,
        monthlyUsed,
        monthlyLimit,
      });

      return {
        allowed: true,
        remainingBudget,
        monthlyUsed,
        monthlyLimit,
        userDailyUsed: 0,
        userDailyLimit: 0,
        usagePercentage,
        shouldFallback: true,
        reason: 'Monthly budget exhausted. Falling back to secondary provider.',
      };
    }

    // Check per-user daily limit
    const dailyLimits = rawSettings.perUserDailyLimit || {
      admin: 5,
      qa_lead: 2,
      qa_tester: 1,
    };

    const userDailyLimit = dailyLimits[userRole as keyof typeof dailyLimits] ?? 0;
    const userDailyUsed = await this.tokenTracker.getUserDailyCost(userId);

    if (userDailyUsed + estimatedCost > userDailyLimit) {
      this.logger.warn({
        message: 'User daily limit exceeded',
        userId,
        userRole,
        userDailyUsed,
        userDailyLimit,
      });

      return {
        allowed: false,
        remainingBudget,
        monthlyUsed,
        monthlyLimit,
        userDailyUsed,
        userDailyLimit,
        usagePercentage,
        shouldFallback: false,
        reason: `Daily limit exceeded. Used: €${userDailyUsed.toFixed(4)}, Limit: €${userDailyLimit.toFixed(2)}`,
      };
    }

    // Check per-purpose allocation
    const purposeLimit = (monthlyLimit * (settings.allocations[purpose] || 20)) / 100;
    const purposeUsed = await this.getPurposeUsage(purpose);

    if (purposeUsed + estimatedCost > purposeLimit) {
      this.logger.warn({
        message: `Purpose allocation exceeded for ${purpose}`,
        userId,
        purposeUsed,
        purposeLimit,
      });

      // Still allow but log warning — purpose allocation is soft limit
      this.logger.warn(`Soft limit: ${purpose} allocation at ${((purposeUsed / purposeLimit) * 100).toFixed(1)}%`);
    }

    return {
      allowed: true,
      remainingBudget,
      monthlyUsed,
      monthlyLimit,
      userDailyUsed,
      userDailyLimit,
      usagePercentage,
      shouldFallback: false,
    };
  }

  /**
   * Get current budget status (for dashboard/settings).
   */
  async getBudgetStatus(): Promise<{
    monthlyBudget: number;
    monthlyUsed: number;
    remainingBudget: number;
    usagePercentage: number;
    byPurpose: Record<string, number>;
  }> {
    const rawSettings = await this.settingsService.getBudgetSettings();
    const settings = this.normalizeBudgetSettings(rawSettings);
    const monthlyBudget = settings.monthlyLimit;
    const monthlyUsed = await this.tokenTracker.getMonthlyTotalCost();
    const byPurpose = await this.tokenTracker.getMonthlyCostByAction();

    return {
      monthlyBudget,
      monthlyUsed,
      remainingBudget: monthlyBudget - monthlyUsed,
      usagePercentage: (monthlyUsed / monthlyBudget) * 100,
      byPurpose,
    };
  }

  // ─── Private Helpers ───────────────────────────────────────

  /**
   * Check if any alert thresholds have been crossed and log alerts.
   * In a full implementation, this would trigger notifications via NotificationService.
   */
  private async checkAlertThresholds(
    usagePercentage: number,
    userId: string,
  ): Promise<void> {
    const rawSettings = await this.settingsService.getBudgetSettings();
    const normalizedSettings = this.normalizeBudgetSettings(rawSettings);

    const thresholds = Array.isArray(rawSettings?.alertThresholds) && rawSettings.alertThresholds.length > 0
      ? rawSettings.alertThresholds
      : [normalizedSettings.alertThreshold];

    for (const threshold of thresholds) {
      if (usagePercentage >= threshold && !this.alertedThresholds.has(threshold)) {
        this.alertedThresholds.add(threshold);

        this.logger.warn({
          message: `Budget alert: ${threshold}% threshold reached`,
          usagePercentage: usagePercentage.toFixed(1),
          threshold,
        });

        // Send budget alert notification
        await this.notificationsService.send(
          userId,
          NotificationType.BUDGET_ALERT,
          'Budget Limit reached',
          `Alert: You have reached ${threshold}% of your monthly LLM limit (${usagePercentage.toFixed(1)}% used).`,
          { threshold, usagePercentage },
        );
      }
    }
  }

  /**
   * Get monthly cost for a specific purpose.
   */
  private async getPurposeUsage(
    purpose: 'generation' | 'chatbot' | 'parsing',
  ): Promise<number> {
    const breakdown = await this.tokenTracker.getMonthlyCostByAction();

    if (purpose === 'chatbot') {
      return (
        (breakdown['chatbot_query'] || 0) +
        (breakdown['chatbot_action'] || 0) +
        (breakdown['chatbot_jira'] || 0)
      );
    }

    if (purpose === 'generation') {
      return (
        (breakdown['generation'] || 0) +
        (breakdown['test_case_evaluation'] || 0) +
        (breakdown['coverage_analysis'] || 0)
      );
    }

    return breakdown[purpose] || 0;
  }
}
