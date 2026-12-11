export const engines = ['freecad', 'solidcraft', 'openscad'] as const;
export type Engine = (typeof engines)[number];

export const designKinds = ['prompt', 'reverse'] as const;
export type DesignKind = (typeof designKinds)[number];

export type DesignFileKind = 'skill' | 'agent' | 'model';

export interface Project {
  id: string;
  owner_id: string;
  name: string;
}

export interface DesignRow {
  id: string;
  owner_id: string | null;
  project_id: string | null;
  title: string;
  summary: string;
  prompt: string | null;
  engine: Engine;
  kind: DesignKind;
  image_path: string | null;
  share_prompt: boolean;
  share_image: boolean;
  is_public: boolean;
  is_example: boolean;
  replicate_count: number;
  created_at: string;
}

export interface DesignFileRow {
  id: string;
  design_id: string;
  owner_id: string;
  kind: DesignFileKind;
  name: string;
  path: string | null;
  size_bytes: number | null;
  shared: boolean;
  content: string | null;
}

export const engineLabels: Record<Engine, string> = {
  freecad: 'FreeCAD',
  solidcraft: 'SolidCraft',
  openscad: 'OpenSCAD',
};
