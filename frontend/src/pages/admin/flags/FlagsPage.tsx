import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { FeatureFlagsManagement } from '@/components/admin/FeatureFlagsManagement';

export function FlagsPage() {
  return (
    <PageContainer title="Feature Flags" description="Manage feature toggles and experimental features.">
      <ErrorBoundary>
        <FeatureFlagsManagement />
      </ErrorBoundary>
    </PageContainer>
  );
}
