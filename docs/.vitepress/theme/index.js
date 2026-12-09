// The default theme, umlimator's brand colours, <umlimator-map> for ```umlimator blocks,
// custom interactive site components, and light/dark syncing on live diagram frames.
import DefaultTheme from 'vitepress/theme';
import '../../../lib/umlimator-theme.css';
import './custom.css';
import { followSiteTheme } from './frames.js';
import HomeHeroStage from './HomeHeroStage.vue';
import MotionShowcase from './MotionShowcase.vue';
import DomainBento from './DomainBento.vue';
import CatalogFilter from './CatalogFilter.vue';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('HomeHeroStage', HomeHeroStage);
    app.component('MotionShowcase', MotionShowcase);
    app.component('DomainBento', DomainBento);
    app.component('CatalogFilter', CatalogFilter);
    if (!import.meta.env.SSR) {
      import('../../../lib/umlimator-element.js');
      followSiteTheme(document);
    }
  },
};
