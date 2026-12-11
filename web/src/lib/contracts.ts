export const designCategories = ['mechanical', 'enclosure', 'organic', 'scan', 'other'] as const;
export type DesignCategory = (typeof designCategories)[number];

export const designOrigins = ['prompt', 'reverse', 'scan', 'manual'] as const;
export type DesignOrigin = (typeof designOrigins)[number];

export const designLicenses = ['cc-by', 'cc-by-sa', 'cc0', 'mit', 'gpl-3.0'] as const;
export type DesignLicense = (typeof designLicenses)[number];

export interface Profile {
  id: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface Design {
  id: string;
  owner_id: string;
  title: string;
  summary: string;
  category: DesignCategory;
  origin: DesignOrigin;
  license: DesignLicense;
  prompt: string | null;
  engine: string | null;
  agent: string | null;
  cover_path: string | null;
  file_path: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiResult<T> {
  data: T | null;
  error: string | null;
}
