import { AppIconName } from 'src/app/shared/icon/icons';

export interface PopularIcon {
  name: string;
  icon: AppIconName;
}

export interface IconCategory {
  labelKey: string;
  icons: PopularIcon[];
}

export const POPULAR_ICON_CATEGORIES: IconCategory[] = [
  {
    labelKey: 'CREATE_PROD_SPEC._icon_cat_business',
    icons: [
      { name: 'building', icon: 'building' },
      { name: 'users', icon: 'users' },
      { name: 'building-user', icon: 'building-community' },
      { name: 'sitemap', icon: 'share' },
      { name: 'clipboard-list', icon: 'clipboard-list' },
      { name: 'gears', icon: 'settings' },
      { name: 'arrows-move', icon: 'arrows-move' },
      { name: 'clock', icon: 'clock' },
      { name: 'globe', icon: 'world' },
      { name: 'sliders', icon: 'adjustments-horizontal' },
      { name: 'plug-circle-plus', icon: 'plug-connected' },
    ],
  },
  {
    labelKey: 'CREATE_PROD_SPEC._icon_cat_data',
    icons: [
      { name: 'brain', icon: 'brain' },
      { name: 'chart-line', icon: 'chart-line' },
      { name: 'database', icon: 'database' },
      { name: 'chart-pie', icon: 'chart-pie' },
      { name: 'search', icon: 'search' },
      { name: 'lightbulb', icon: 'bulb' },
      { name: 'gauge', icon: 'gauge' },
      { name: 'eye', icon: 'eye' },
      { name: 'shuffle', icon: 'arrows-shuffle' },
      { name: 'chart-bar', icon: 'chart-bar' },
    ],
  },
  {
    labelKey: 'CREATE_PROD_SPEC._icon_cat_security',
    icons: [
      { name: 'shield', icon: 'shield' },
      { name: 'building-shield', icon: 'building-fortress' },
      { name: 'user-shield', icon: 'user-shield' },
      { name: 'certificate', icon: 'certificate' },
      { name: 'balance', icon: 'scale' },
      { name: 'lock', icon: 'lock' },
      { name: 'hard-drive', icon: 'server-2' },
    ],
  },
  {
    labelKey: 'CREATE_PROD_SPEC._icon_cat_tech',
    icons: [
      { name: 'cloud', icon: 'cloud' },
      { name: 'code', icon: 'code' },
      { name: 'laptop-code', icon: 'device-laptop' },
      { name: 'server', icon: 'server' },
      { name: 'mobile', icon: 'device-mobile' },
      { name: 'tools', icon: 'tools' },
    ],
  },
  {
    labelKey: 'CREATE_PROD_SPEC._icon_cat_customer',
    icons: [
      { name: 'headset', icon: 'headset' },
      { name: 'comments', icon: 'messages' },
      { name: 'file', icon: 'file-text' },
      { name: 'graduation-cap', icon: 'school' },
      { name: 'bolt', icon: 'bolt' },
      { name: 'star', icon: 'star' },
      { name: 'handshake', icon: 'heart-handshake' },
    ],
  },
];

export const POPULAR_ICONS: PopularIcon[] = POPULAR_ICON_CATEGORIES.flatMap(c => c.icons);

export function findIconByName(name: string | undefined | null): AppIconName | null {
  if(!name) return null;
  const found = POPULAR_ICONS.find(i => i.name === name);
  return found ? found.icon : null;
}
