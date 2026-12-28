const parseCategories = (raw) =>
  (raw || 'Conference,Workshop,Hackathon,Seminar,Community,Corporate')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);

export const appConfig = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || 'EventHub',
  orgName: process.env.NEXT_PUBLIC_ORG_NAME || 'Your Organization',
  primaryColor: process.env.NEXT_PUBLIC_PRIMARY_COLOR || '#4f46e5',
  accentColor: process.env.NEXT_PUBLIC_ACCENT_COLOR || '#06b6d4',
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1',
  categories: parseCategories(process.env.NEXT_PUBLIC_EVENT_CATEGORIES)
};

export function applyThemeVariables() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--primary', appConfig.primaryColor);
  root.style.setProperty('--accent', appConfig.accentColor);
}
