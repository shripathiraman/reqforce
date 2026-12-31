import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { FeatureFlagsManagement } from '@/components/admin/FeatureFlagsManagement';

export function FlagsPage() {
  return (
    <PageContainer title="Feature Flags" description="Show or hide parts of the app for everyone.">
      <ErrorBoundary>
        <FeatureFlagsManagement />
      </ErrorBoundary>
    </PageContainer>
  );
}
