import type { Handle, MapModel, RenderOptions, Events } from '@cyberskill/umlimator';

export const UMLIMATOR_MODEL_ANNOTATION = 'umlimator.dev/model';
export const UMLIMATOR_VIEW_ANNOTATION = 'umlimator.dev/view';
export const UMLIMATOR_SKIN_ANNOTATION = 'umlimator.dev/skin';
export const UMLIMATOR_VIEWS_ANNOTATION = 'umlimator.dev/views';

export interface BackstageEntity {
  apiVersion?: string;
  kind: string;
  metadata: {
    name: string;
    namespace?: string;
    title?: string;
    annotations?: Record<string, string>;
  };
  spec?: {
    umlimator?: MapModel | { model?: string | MapModel; view?: string; skin?: string };
    [key: string]: unknown;
  };
}

export interface ParsedEntityUmlimatorSpec {
  available: boolean;
  modelRef: string | null;
  inlineModel: MapModel | null;
  view: string | null;
  skin: string | null;
  source: 'annotation' | 'spec' | null;
}

export interface CatalogProcessorOptions {
  loadModel?: (ref: string, location: unknown, entity: BackstageEntity) => Promise<MapModel | null> | MapModel | null;
}

export function isSSR(): boolean;
export function isUmlimatorAvailable(entity: BackstageEntity): boolean;
export function parseEntityUmlimatorSpec(entity: BackstageEntity): ParsedEntityUmlimatorSpec;

export class UmlimatorCatalogProcessor {
  constructor(options?: CatalogProcessorOptions);
  getProcessorName(): string;
  validateEntityKind(entity: BackstageEntity): Promise<boolean>;
  preProcessEntity(entity: BackstageEntity, location?: unknown): Promise<BackstageEntity>;
  postProcessEntity(entity: BackstageEntity, location?: unknown, emit?: (item: unknown) => void): Promise<BackstageEntity>;
}

export interface EntityUmlimatorCardProps extends RenderOptions {
  entity?: BackstageEntity;
  model?: MapModel;
  title?: string;
  skin?: string;
  height?: number | string;
  render?: (container: HTMLElement, model: MapModel, options?: RenderOptions) => Handle;
  react?: unknown;
  onSelect?: (e: Events['select']) => void;
  onOpen?: (e: Events['open']) => void;
  onViewChange?: (e: Events['viewchange']) => void;
}

export function createEntityUmlimatorCard(config?: {
  react?: unknown;
  render?: EntityUmlimatorCardProps['render'];
  useEntity?: () => { entity: BackstageEntity };
}): (props: EntityUmlimatorCardProps) => unknown;

export const EntityUmlimatorCard: (props: EntityUmlimatorCardProps) => unknown;
export function createUmlimatorPlugin(config?: Parameters<typeof createEntityUmlimatorCard>[0]): {
  id: string;
  EntityUmlimatorCard: typeof EntityUmlimatorCard;
  UmlimatorCatalogProcessor: typeof UmlimatorCatalogProcessor;
  isUmlimatorAvailable: typeof isUmlimatorAvailable;
  parseEntityUmlimatorSpec: typeof parseEntityUmlimatorSpec;
};
export const umlimatorPlugin: ReturnType<typeof createUmlimatorPlugin>;
