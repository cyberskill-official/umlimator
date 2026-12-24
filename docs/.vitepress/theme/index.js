// The default theme in the CyberSkill Design System's tokens and fonts (@cyberskill/design, a dependency of
// docs/package.json; custom.css points VitePress's variables at them), <umlimator-map> for ```umlimator blocks,
// custom interactive site components, and light/dark syncing on live diagram frames.
import { h } from 'vue';
// the default theme without its own typeface: the site's two font variables point at the design system's faces
// (custom.css), so the 14 files of the default face were served and never used
import DefaultTheme from 'vitepress/theme-without-fonts';
import '@cyberskill/design/tokens.css';
import '@cyberskill/design/fonts.css';
import '../../../lib/umlimator-theme.css';
import './custom.css';
import { followSiteTheme } from './frames.js';
import { lazyElements } from './lazy.js';
import HeroDiagram from './HeroDiagram.vue';
import HomeHeroStage from './HomeHeroStage.vue';
import MotionShowcase from './MotionShowcase.vue';
import DomainBento from './DomainBento.vue';
import CatalogFilter from './CatalogFilter.vue';

export default {
  extends: DefaultTheme,
  // the home page's hero shows a live diagram on its first screen: beside the text on a wide screen, above it on a phone
  Layout: () => h(DefaultTheme.Layout, null, { 'home-hero-image': () => h(HeroDiagram) }),
  enhanceApp({ app }) {
    app.component('HomeHeroStage', HomeHeroStage);
    app.component('MotionShowcase', MotionShowcase);
    app.component('DomainBento', DomainBento);
    app.component('CatalogFilter', CatalogFilter);
    if (!import.meta.env.SSR) {
      // <umlimator-map> (and the module it draws with) loads only when a page has one, as it nears the screen
      lazyElements(document, () => import('../../../lib/umlimator-element.js'));
      followSiteTheme(document);
      // Escape closes the phone's navigation screen and hands focus back to its button, as it closes the sidebar drawer
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.isComposing) return;
        const open = document.querySelector('.VPNavBarHamburger[aria-expanded="true"]');
        if (open) { open.click(); open.focus(); }
      });
    }
  },
};
