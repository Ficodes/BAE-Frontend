import { AppIconName } from 'src/app/shared/icon/icons';

export const DEFAULT_CATEGORY_ICON: AppIconName = 'stack-2';

export const CATEGORY_ICONS: Record<string, AppIconName> = {
  Security: 'shield-half',
  Infrastructure: 'server',
  Productivity: 'bolt',
  DevOps: 'code',
  Professional: 'briefcase',
  Specific: 'stack-2',
  'Data and AI': 'brain',
  Integration: 'plug',
};

export function iconForCategory(name: string | null | undefined): AppIconName {
  if (!name) return DEFAULT_CATEGORY_ICON;
  return CATEGORY_ICONS[name] ?? DEFAULT_CATEGORY_ICON;
}
