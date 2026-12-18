import { Type } from '@angular/core';

export interface ThemeAssetConfig {
  logoUrl: string;
  logoDarkUrl?: string;
  faviconUrl?: string;
  jumboBgUrl?: string;
  cardDefaultBgUrl?: string;
  // other specific theme assets
}

export interface NavHeaderLink {
  label: string;
  navLinks: NavLink[];
}

export interface NavLink {
  label: string; // Text to be shown, ie. 'About Us', 'Contact'
  id?: string; // dropdown ID, ie: 'browseDropdown'
  environmentName?: string;

  // simple link
  url?: string;   // URL or router link
  isRouterLink?: boolean; // true if routerLink, false if external link

  // Dropdown menu links
  children?: NavLink[];

  icon?: string; // Optional: icon next to the link
}

export interface ThemeLinkConfig {
  headerLinks?: NavLink[];
  footerLinks?: NavHeaderLink[];
  footerLinksColsNumber?: number;
  marketplaceHomeUrl?: string;

  // Social networks
  linkedin?: string;
  youtube?: string;
  twitter?: string;

  // Add more theme specific links
  privacyPolicy?: string;
  termsOfService?: string;
  contactUs?: string;
}

export interface ThemeColorsConfig {
  // Optional: to manage base colors from JS moreover from CSS vars
  primary?: string;
  secondary?: string;
}

export interface ThemeAuthUrlsConfig {
  loginUrl?: string; // loginURL
  registerUrl?: string; // registerURL
  // Other possible URLs..
}

export interface DashboardConfig {
  showFeaturedOfferings?: boolean;
  showPlatformBenefits?: boolean;
  // Add more sections
}

export interface CatalogsPageSectionsConfig {
  header?: Type<unknown>;
}

export interface CatalogsCardsConfig {
  fallbackLogoUrl?: string;
}

export interface CatalogsPageConfig {
  sections?: CatalogsPageSectionsConfig;
  cards?: CatalogsCardsConfig;
}

export interface WorkspaceHelpConfig {
  title: string;
  description: string;
  actionLabel: string;
}

export interface WorkspaceInfoMessageConfig {
  title: string;
  description: string;
}

export interface WorkspaceOfferFormConfig {
  categoryHelp?: WorkspaceInfoMessageConfig;
}

/**
 * Components a theme uses in place of the default ones in the profile area. Each entry names a
 * component class; the component itself holds the theme-specific behavior.
 */
export interface ProfileThemeConfig {
  /** Replaces the default organization form (OrgInfoComponent), usually by extending it. */
  organizationInfo?: Type<unknown>;
  /** Shown once a user acts for an organization, e.g. to check its profile. None by default. */
  sessionNotice?: Type<unknown>;
}

export interface WorkspaceConfig {
  sellerOfferingsHelp?: WorkspaceHelpConfig;
  offerForm?: WorkspaceOfferFormConfig;
}

export interface ThemeFeaturesConfig {
  colorSchemeSelector?: boolean;
  darkMode?: boolean;
}

export interface ThemeMetaTagConfig {
  name?: string;
  property?: string;
  content: string;
}


export interface ThemeConfig {
  name: string; // Theme Id, ej: 'DOME', 'OCEAN'
  displayName?: string; // Name to be displayed, ej: 'Dome Marketplace', 'Ocean Breeze'
  browserTitle?: string; // Browser tab title
  isDefault?: boolean; // Optional: sets default theme
  assets: ThemeAssetConfig;
  links?: ThemeLinkConfig;
  authUrls?: ThemeAuthUrlsConfig;
  colors?: ThemeColorsConfig;
  dashboard?: DashboardConfig;
  catalogs?: CatalogsPageConfig;
  workspace?: WorkspaceConfig;
  profile?: ProfileThemeConfig;
  features?: ThemeFeaturesConfig;
  metaTags?: ThemeMetaTagConfig[];
  // More theme specific propierties
}
