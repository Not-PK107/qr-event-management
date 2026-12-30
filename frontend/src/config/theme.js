export const appConfig = {
  appName: 'EventHub',
  orgName: 'Your Organization',
  primaryColor: '#4f46e5',
  accentColor: '#06b6d4',
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1',
  catalystDomain: (process.env.NEXT_PUBLIC_CATALYST_DOMAIN || '').replace(/\/+$/, ''),
  categories: ['Conference', 'Workshop', 'Hackathon', 'Seminar', 'Community', 'Corporate']
};

export function applyThemeVariables() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--primary', appConfig.primaryColor);
  root.style.setProperty('--accent', appConfig.accentColor);
}

/**
 * Redirects the browser directly to Catalyst Hosted Authentication.
 */
export function redirectToCatalystAuth() {
  if (typeof window === 'undefined') return false;
  const authOrigin = window.location.origin || appConfig.catalystDomain;
  if (!authOrigin) return false;
  const hostedLoginUrl = `${authOrigin}/__catalyst/auth/login`;
  const callbackUrl = `${authOrigin}/login?catalyst_auth=1`;
  window.location.href = `${hostedLoginUrl}?service_url=${encodeURIComponent(callbackUrl)}`;
  return true;
}
