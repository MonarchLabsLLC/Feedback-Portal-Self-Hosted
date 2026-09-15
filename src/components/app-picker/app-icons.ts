import { AppWindow, type LucideIcon } from "lucide-react";
// Empty by default. Installers may add their own app-specific presentation.
export const APP_ICON_MAP: Record<string, LucideIcon> = {};
export const GENERAL_CATEGORY_SLUGS = new Set<string>();
export const APP_COLOR_MAP: Record<string, [string, string, string]> = {};
export const DEFAULT_APP_ICON = AppWindow;
