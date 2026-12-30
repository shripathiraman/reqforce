import React from 'react';
import { BRAND } from '@/config/brand.config';

interface AuthLayoutProps {
  children: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex bg-white dark:bg-slate-950">
      {/* LEFT PANEL — Branding (hidden on mobile) */}
      <div
        className="hidden md:flex md:w-1/2 lg:w-[45%] flex-col justify-between
                    bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700
                    p-10 text-white relative overflow-hidden"
      >
        {/* Background decorative pattern */}
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              'radial-gradient(circle at 2px 2px, white 1px, transparent 0)',
            backgroundSize: '32px 32px',
          }}
        />

        {/* Logo */}
        <div className="relative flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">
            <span className="text-white font-bold text-lg">{BRAND.initial}</span>
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">{BRAND.name}</span>
            <span className="ml-2 text-[10px] font-semibold bg-white/20 px-1.5 py-0.5 rounded uppercase tracking-wider">
              BETA
            </span>
          </div>
        </div>

        {/* Feature highlights (middle) */}
        <div className="relative space-y-6">
          <div>
            <h2 className="text-3xl font-bold leading-tight mb-3">
              AI-powered test case generation from JIRA tickets
            </h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Sync your JIRA tickets, generate comprehensive test cases with AI,
              and manage your QA pipeline — all in one place.
            </p>
          </div>

          {[
            { icon: '⚡', text: 'Auto-generate test cases from requirements' },
            { icon: '🔗', text: 'Native JIRA & Atlassian integration' },
            { icon: '📊', text: 'Full audit trail & budget tracking' },
          ].map((f) => (
            <div key={f.text} className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-sm">
                {f.icon}
              </span>
              <span className="text-sm text-slate-200">{f.text}</span>
            </div>
          ))}
        </div>

        {/* Tagline */}
        <div className="relative">
          <p className="text-slate-300 text-sm">
            {BRAND.tagline}
          </p>
        </div>
      </div>

      {/* RIGHT PANEL — Form */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-10 bg-white dark:bg-slate-950">
        <div className="w-full max-w-[400px]">
          {/* Mobile-only logo */}
          <div className="md:hidden flex items-center gap-2 mb-8 justify-center">
            <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-white flex items-center justify-center">
              <span className="text-white dark:text-slate-900 font-bold">{BRAND.initial}</span>
            </div>
            <span className="text-lg font-bold text-slate-900 dark:text-white">
              {BRAND.name}
            </span>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
