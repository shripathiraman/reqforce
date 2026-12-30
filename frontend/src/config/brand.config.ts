export interface Branding {
  appName: string;
  tagline: string;
  /** #rrggbb, lower case */
  primaryColor: string;
  /** A PNG as a data URL. Without one, the first letter of the name is shown. */
  logo: string | null;
}

/** The look until an admin saves another one. Spec: docs/specs/branding.md. */
export const DEFAULT_BRANDING: Branding = {
  appName: 'Qyntra',
  tagline: 'Engineering Quality with Intelligence.',
  primaryColor: '#7c3aed',
  logo: null,
};
