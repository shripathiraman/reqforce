import { useLocation, Link } from 'react-router-dom';
import { routeLabels, navSections } from '@/config/navigation.config';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

/** Map single-segment routes to their section label */
function getSectionLabel(pathname: string): string | null {
  for (const section of navSections) {
    if (section.items.some((item) => item.path === pathname)) {
      return section.label;
    }
  }
  return null;
}

export function TopbarBreadcrumbs() {
  const location = useLocation();
  const pathname = location.pathname;

  // Build breadcrumb segments from the pathname
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const crumbs: { label: string; href: string; isLast: boolean }[] = [];
  let accumulatedPath = '';

  for (let i = 0; i < segments.length; i++) {
    accumulatedPath += `/${segments[i]}`;
    const label = routeLabels[accumulatedPath] ?? segments[i].replace(/-/g, ' ');
    crumbs.push({
      label: label.charAt(0).toUpperCase() + label.slice(1),
      href: accumulatedPath,
      isLast: i === segments.length - 1,
    });
  }

  // For single-level routes (e.g. /dashboard), show "Section / Page"
  if (crumbs.length === 1) {
    const sectionLabel = getSectionLabel(pathname);
    if (!sectionLabel) return null;

    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <span className="text-muted-foreground">{sectionLabel}</span>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbPage>{crumbs[0].label}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, idx) => (
          <BreadcrumbItem key={crumb.href}>
            {idx > 0 && <BreadcrumbSeparator />}
            {crumb.isLast ? (
              <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
            ) : (
              <BreadcrumbLink asChild>
                <Link to={crumb.href}>{crumb.label}</Link>
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
