export type PartCategory =
  | 'poutres'
  | 'engrenages'
  | 'axes'
  | 'connecteurs'
  | 'roues'
  | 'mecanismes';

export type TechnicColorId =
  | 'orange'
  | 'yellow'
  | 'red'
  | 'blue'
  | 'dark-gray'
  | 'light-gray'
  | 'black'
  | 'white'
  | 'tan'
  | 'lime';

export interface TechnicColorDef {
  id: TechnicColorId;
  name: string;
  hex: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
}

export interface TechnicPartDefinition {
  id: string;
  code: string;
  name: string;
  category: PartCategory;
  dimensions: string;
  weightGrams: number;
  defaultColor: TechnicColorId;
  availableColors: TechnicColorId[];
  description: string;
  mechanicalRole: string;
}

export interface SpinSpec {
  axis: 'x' | 'y' | 'z';
  speed: number; // radians/sec multiplier (sign controls direction for gear meshing)
}

export interface PlacedPart {
  uid: string;
  partId: string;
  color: TechnicColorId;
  position: [number, number, number]; // in LEGO studs (1L = 1 unit)
  rotation: [number, number, number]; // Euler degrees [rx, ry, rz]
  explodeOffset?: [number, number, number]; // Direction/offset during exploded view
  spin?: SpinSpec; // Optional animation rotation around local axis
  label?: string;
}

export interface BuildStep {
  stepNumber: number;
  title: string;
  instruction: string;
  tip?: string;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  parts: PlacedPart[];
}

export type DifficultyLevel = 'Débutant' | 'Intermédiaire' | 'Avancé';

export interface TechnicProject {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category: string;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  heroImage: string;
  accentColor: string;
  summary: string;
  mechanisms: string[];
  defaultCamera: {
    position: [number, number, number];
    target: [number, number, number];
  };
  steps: BuildStep[];
}

export interface BomItem {
  key: string; // `${partId}::${color}`
  part: TechnicPartDefinition;
  color: TechnicColorId;
  quantity: number;
  stepNumbers: number[];
}

export type AppView = 'projects' | 'builder' | 'catalog' | 'parts-list';
