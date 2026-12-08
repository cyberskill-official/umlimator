import type { Handle, MapModel, MapState, Ref, RenderOptions, Events, ExportOptions, Overlay, Lit, Story } from '@cyberskill/umlimator';

export type UmlimatorRenderFn = (container: HTMLElement, model: MapModel, options?: RenderOptions & { skin?: string; grid?: number }) => Handle;

export interface VueRef<T> {
  value: T;
}

export interface UseUmlimatorOptions extends RenderOptions {
  model: MapModel | VueRef<MapModel> | (() => MapModel);
  view?: string | VueRef<string | undefined> | (() => string | undefined);
  flow?: boolean | VueRef<boolean | undefined> | (() => boolean | undefined);
  speed?: number | VueRef<number | undefined> | (() => number | undefined);
  skin?: string;
  grid?: number;
  render?: UmlimatorRenderFn;
  vue?: unknown;
  onSelect?: (e: Events['select']) => void;
  onOpen?: (e: Events['open']) => void;
  onViewChange?: (e: Events['viewchange']) => void;
  onEdit?: (e: Events['edit']) => void;
  onState?: (e: Events['state']) => void;
  onReady?: (handle: Handle) => void;
  onError?: (error: unknown) => void;
}

export interface UseUmlimatorReturn {
  containerRef: VueRef<HTMLElement | null>;
  handle: VueRef<Handle | null>;
  state: VueRef<MapState | null>;
  ready: VueRef<boolean>;
  error: VueRef<unknown>;
  update(model: MapModel): void;
  destroy(): void;
  setView(viewId: string): Promise<boolean>;
  select(ref: Ref | null): void;
  zoomTo(target: string | Ref | { view: string }): boolean | Promise<boolean>;
  fit(): void;
  toSVG(options?: ExportOptions): string;
  toPNG(options?: ExportOptions): Promise<Blob | null>;
  highlight(refs: Lit[] | null, options?: { layer?: string }): void;
  overlay(name: string, layer: Overlay | null): void;
  lens(id: string | null): boolean;
  play(id: string | Story | null, options?: { step?: number; auto?: boolean }): ReturnType<Handle['play']>;
  tour(path: string[] | null, options?: { speed?: number }): Promise<boolean>;
}

export function isSSR(): boolean;
export function configureUmlimatorVue(config: { vue?: unknown; render?: UmlimatorRenderFn }): void;
export function createVueBindings(config?: { vue?: unknown; render?: UmlimatorRenderFn }): {
  UmlimatorDiagram: unknown;
  useUmlimator: (options: UseUmlimatorOptions, emit?: (event: string, payload: unknown) => void) => UseUmlimatorReturn;
};
export function useUmlimator(options: UseUmlimatorOptions, emit?: (event: string, payload: unknown) => void): UseUmlimatorReturn;
export const UmlimatorDiagram: {
  name: string;
  props: Record<string, unknown>;
  emits: string[];
  setup(props: Record<string, unknown>, ctx?: { emit?: (event: string, payload: unknown) => void; expose?: (exposed: Record<string, unknown>) => void }): () => unknown;
};
