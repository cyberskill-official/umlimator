import type { Handle, MapModel, MapState, Ref, RenderOptions, Events, ExportOptions, Overlay, Lit, Story } from '@cyberskill/umlimator';

export type UmlimatorRenderFn = (container: HTMLElement, model: MapModel, options?: RenderOptions & { skin?: string; grid?: number }) => Handle;

export interface UmlimatorController {
  readonly handle: Handle | null;
  readonly state: MapState | null;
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

export interface UmlimatorActionParams extends RenderOptions {
  model: MapModel;
  skin?: string;
  grid?: number;
  render?: UmlimatorRenderFn;
  onHandle?: (controller: UmlimatorController) => void;
  onReady?: (handle: Handle) => void;
  onError?: (error: unknown) => void;
  onSelect?: (e: Events['select']) => void;
  onOpen?: (e: Events['open']) => void;
  onViewChange?: (e: Events['viewchange']) => void;
  onEdit?: (e: Events['edit']) => void;
  onState?: (e: Events['state']) => void;
  onClick?: (e: Events['click']) => void;
  onChange?: (e: Events['change']) => void;
  onExpand?: (e: Events['expand']) => void;
  onStory?: (e: Events['story']) => void;
  onLens?: (e: Events['lens']) => void;
}

export function isSSR(): boolean;
export function configureUmlimatorSvelte(config: { render?: UmlimatorRenderFn }): void;
export function umlimatorAction(node: HTMLElement, params: UmlimatorActionParams): {
  update(nextParams: UmlimatorActionParams): void;
  destroy(): void;
};
export function renderSSRPlaceholder(params?: { view?: string; skin?: string }): string;
