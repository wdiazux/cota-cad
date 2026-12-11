import type { Database, Tables } from './database.types';

export type Profile = Tables<'profiles'>;
export type Project = Tables<'projects'>;
export type Design = Tables<'designs'>;
export type DesignFile = Tables<'design_files'>;
export type PublicDesign = Database['public']['Views']['public_designs']['Row'];

export interface ApiResult<T> {
  data: T | null;
  error: string | null;
}
