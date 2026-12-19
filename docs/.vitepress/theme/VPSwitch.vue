<!-- VitePress's VPSwitch (theme-default/components/VPSwitch.vue, 1.6.4) with one change: its edge colour does not
     animate when the theme changes (see the note in the style block). config.mts aliases ./VPSwitch.vue to this file. -->
<template>
  <button class="VPSwitch" type="button" role="switch">
    <span class="check">
      <span class="icon" v-if="$slots.default">
        <slot />
      </span>
    </span>
  </button>
</template>

<style scoped>
.VPSwitch {
  position: relative;
  border-radius: 11px;
  display: block;
  width: 40px;
  height: 22px;
  flex-shrink: 0;
  border: 1px solid var(--vp-input-border-color);
  background-color: var(--vp-input-switch-bg-color);
}

/* the edge eases to its hover colour only under the pointer: when the theme flips it takes the new theme's colour at
   once, so it is never a quarter of a second at a colour between the two that neither theme's track shows (1.66:1) */
.VPSwitch:hover {
  border-color: var(--vp-c-brand-1);
  transition: border-color 0.25s;
}

.check {
  position: absolute;
  top: 1px;
  /*rtl:ignore*/
  left: 1px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: var(--vp-c-neutral-inverse);
  box-shadow: var(--vp-shadow-1);
  transition: transform 0.25s !important;
}

.icon {
  position: relative;
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  overflow: hidden;
}

.icon :deep([class^='vpi-']) {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
  color: var(--vp-c-text-2);
}

.dark .icon :deep([class^='vpi-']) {
  color: var(--vp-c-text-1);
  transition: opacity 0.25s !important;
}
</style>
