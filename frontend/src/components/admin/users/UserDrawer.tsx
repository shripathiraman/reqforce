import React, { useState, useEffect } from 'react';
import { X, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { User, UserRole } from '@/types/user.types';

interface UserDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  editingUser?: User | null;
  onSubmit: (data: {
    name: string;
    email: string;
    role: UserRole;
    setupMethod: 'send_email' | 'temp_password';
    requirePasswordReset?: boolean;
  }) => Promise<void>;
  isSubmitting?: boolean;
  error?: string;
}

export function UserDrawer({
  isOpen,
  onClose,
  editingUser,
  onSubmit,
  isSubmitting = false,
  error,
}: UserDrawerProps) {
  const [formData, setFormData] = useState({
    name: editingUser?.name || '',
    email: editingUser?.email || '',
    role: editingUser?.role || ('qa_tester' as UserRole),
    setupMethod: 'send_email' as 'send_email' | 'temp_password',
    requirePasswordReset: true,
  });

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Sync form data when editingUser changes (useState initial value only runs once)
  useEffect(() => {
    setFormData({
      name: editingUser?.name ?? '',
      email: editingUser?.email ?? '',
      role: editingUser?.role ?? 'qa_tester',
      setupMethod: 'send_email',
      requirePasswordReset: true,
    });
    setValidationErrors({});
  }, [editingUser]);

  const isEditing = !!editingUser;

  const validateForm = () => {
    const errors: Record<string, string> = {};

    if (!formData.name.trim()) {
      errors.name = 'Full name is required';
    }
    if (!formData.email.trim()) {
      errors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.email = 'Invalid email format';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    try {
      await onSubmit(formData);
      setFormData({
        name: '',
        email: '',
        role: 'qa_tester',
        setupMethod: 'send_email',
        requirePasswordReset: true,
      });
      setValidationErrors({});
    } catch {
      // Error is handled by parent component
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 z-40 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 motion-reduce:opacity-50"
        onClick={onClose}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      />

      {/* Drawer - full screen on mobile, right side on desktop */}
      <div className="fixed inset-0 lg:inset-auto lg:right-0 lg:top-0 lg:bottom-0 lg:w-[520px] bg-background z-50 flex flex-col overflow-y-auto motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-300 lg:motion-safe:duration-200">
        {/* Header */}
        <div className="border-b border-border px-6 sm:px-8 py-5 flex items-center justify-between bg-gradient-to-r from-primary/5 to-transparent">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {isEditing ? 'Edit User' : 'Invite User'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {isEditing
                ? 'Update user information and permissions'
                : 'Create a new account for your QA team'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Full name */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2">
                Full Name <span className="text-destructive">*</span>
              </label>
              <Input
                type="text"
                placeholder="John Doe"
                value={formData.name}
                onChange={(e) => {
                  setFormData({ ...formData, name: e.target.value });
                  if (validationErrors.name) {
                    setValidationErrors({ ...validationErrors, name: '' });
                  }
                }}
                disabled={isSubmitting}
                className={`h-10 border-border text-sm rounded-lg transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none ${validationErrors.name ? 'border-destructive' : ''}`}
              />
              {validationErrors.name && (
                <p className="text-xs text-red-600 mt-1.5">{validationErrors.name}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2">
                Work Email <span className="text-destructive">*</span>
              </label>
              <Input
                type="email"
                placeholder="john@example.com"
                value={formData.email}
                onChange={(e) => {
                  setFormData({ ...formData, email: e.target.value });
                  if (validationErrors.email) {
                    setValidationErrors({ ...validationErrors, email: '' });
                  }
                }}
                disabled={isSubmitting || isEditing}
                className={`h-10 border-border text-sm rounded-lg transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none ${validationErrors.email ? 'border-destructive' : ''}`}
              />
              {validationErrors.email && (
                <p className="text-xs text-red-600 mt-1.5">{validationErrors.email}</p>
              )}
              {isEditing && (
                <p className="text-xs text-neutral-500 mt-1.5">Email cannot be changed</p>
              )}
            </div>

            {/* Role */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2">
                Role <span className="text-destructive">*</span>
              </label>
              <Select
                value={formData.role}
                onValueChange={(value) =>
                  setFormData({ ...formData, role: value as UserRole })
                }
                disabled={isSubmitting}
              >
                <SelectTrigger className="h-10 border-border text-sm rounded-lg hover:border-primary/50 focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all outline-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="qa_lead">QA Lead</SelectItem>
                  <SelectItem value="qa_tester">QA Tester</SelectItem>
                  <SelectItem value="viewer">Viewer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Setup method - only show for new users */}
            {!isEditing && (
              <>
                <div className="pt-6 border-t border-border">
                  <label className="block text-sm font-semibold text-foreground mb-4">
                    Account Setup Method
                  </label>

                  <div className="space-y-3">
                    <label className="flex items-start gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-muted focus-within:border-primary focus-within:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/10 has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-colors">
                      <input
                        type="radio"
                        name="setupMethod"
                        value="send_email"
                        checked={formData.setupMethod === 'send_email'}
                        onChange={(e) =>
                          setFormData({ ...formData, setupMethod: e.target.value as 'send_email' | 'temp_password' })
                        }
                        disabled={isSubmitting}
                        className="mt-1 focus:outline-none"
                      />
                      <div>
                        <p className="font-medium text-foreground text-sm">Send setup email</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          User will receive email with setup link
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-muted focus-within:border-primary focus-within:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/10 has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-colors">
                      <input
                        type="radio"
                        name="setupMethod"
                        value="temp_password"
                        checked={formData.setupMethod === 'temp_password'}
                        onChange={(e) =>
                          setFormData({ ...formData, setupMethod: e.target.value as 'send_email' | 'temp_password' })
                        }
                        disabled={isSubmitting}
                        className="mt-1 focus:outline-none"
                      />
                      <div>
                        <p className="font-medium text-foreground text-sm">Generate temporary password</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          You can share password securely
                        </p>
                      </div>
                    </label>

                    {formData.setupMethod === 'send_email' && (
                      <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-200 dark:border-amber-900/30 rounded-lg">
                        <Info className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-amber-800">Feature coming soon</p>
                          <p className="text-xs text-amber-700 mt-0.5">
                            Automated setup emails are not available yet. Please select{' '}
                            <strong>Generate temporary password</strong> to create this account.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Require password reset */}
                <label className="flex items-start gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-muted focus-within:border-primary focus-within:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/10 transition-colors">
                  <input
                    type="checkbox"
                    checked={formData.requirePasswordReset}
                    onChange={(e) =>
                      setFormData({ ...formData, requirePasswordReset: e.target.checked })
                    }
                    disabled={isSubmitting}
                    className="mt-1 focus:outline-none"
                  />
                  <span className="text-sm text-foreground font-medium">
                    Require password reset on first login
                  </span>
                </label>
              </>
            )}

            {/* Error message */}
            {error && (
              <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
                <p className="text-sm text-destructive font-medium">{error}</p>
              </div>
            )}
          </form>
        </div>

        {/* Sticky footer */}
        <div className="border-t border-border px-6 sm:px-8 py-4 bg-muted/50 flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-10 px-5 border-border text-foreground hover:bg-background focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 active:scale-95 transition-all"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || Object.keys(validationErrors).length > 0}
            className="h-10 px-6 bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-sm hover:shadow-md focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 active:scale-95 transition-all"
          >
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Send Invite'}
          </Button>
        </div>
      </div>
    </>
  );
}
