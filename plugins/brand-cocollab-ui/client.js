window.__ModuleLoader__.load({
  id: 'brand-cocollab-ui',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const { jsx, jsxs } = require('react/jsx-runtime');

    const ICON_SRC = 'data:image/png;base64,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';

    // Low-saturation slate-blue & crisp white palette (Claude Code Desktop style)
    const TOKENS_LIGHT = {
      '--dsw-alias-bg-base': '#ffffff',
      '--dsw-alias-bg-layer-1': '#ffffff',
      '--dsw-alias-bg-layer-2': '#f8fafd',
      '--dsw-alias-bg-layer-3': '#f0f5fb',
      '--dsw-alias-bg-overlay': '#eef3f9',
      '--dsw-alias-bg-module-platform': '#f4f7fb',
      '--dsw-alias-bg-multi-select': '#eef3f9',
      '--dsw-alias-bg-document-preview': '#f4f7fb',
      '--dsw-alias-bg-document-selection': 'rgba(74, 111, 165, 0.22)',
      '--dsw-alias-bg-skeleton': 'rgba(74, 111, 165, 0.07)',
      '--dsw-alias-border-l1': 'rgba(74, 111, 165, 0.10)',
      '--dsw-alias-border-l2': 'rgba(74, 111, 165, 0.16)',
      '--dsw-alias-border-l3': 'rgba(74, 111, 165, 0.22)',
      '--dsw-alias-border-l4': 'rgba(74, 111, 165, 0.28)',
      '--dsw-alias-border-selected': '#6c8ebf',
      '--dsw-alias-brand-primary': '#4a6fa5',
      '--dsw-alias-brand-primary-invert': '#ffffff',
      '--dsw-alias-brand-primary-new-colorprimary-new-color': '#4a6fa5',
      '--dsw-alias-brand-text': '#2c4a75',
      '--dsw-alias-button-primary-fill': '#4a6fa5',
      '--dsw-alias-button-primary-hover': '#3c5d8f',
      '--dsw-alias-button-primary-dimmed': '#e5edf7',
      '--dsw-alias-button-info-fill': '#4a6fa5',
      '--dsw-alias-button-info-hover': '#5b7fb3',
      '--dsw-alias-button-elevated-fill': '#ffffff',
      '--dsw-alias-button-floating-fill': '#ffffff',
      '--dsw-alias-button-floating-hover': '#eef3f9',
      '--dsw-alias-button-ghost-active-fill': '#e6eef8',
      '--dsw-alias-button-ghost-active-hover': '#dce7f5',
      '--dsw-alias-button-ghost-active-border': '#8aa4c9',
      '--dsw-alias-button-contrast-fill': '#3c5d8f',
      '--dsw-alias-card-fill': '#f8fafd',
      '--dsw-alias-card-fill-hover': '#eef3f9',
      '--dsw-alias-card-tile-fill': 'rgba(255, 255, 255, 0.8)',
      '--dsw-alias-interactive-bg-hover': 'rgba(74, 111, 165, 0.08)',
      '--dsw-alias-interactive-bg-active': 'rgba(74, 111, 165, 0.14)',
      '--dsw-alias-interactive-bg-hover-accent': 'rgba(74, 111, 165, 0.16)',
      '--dsw-alias-interactive-bg-hover-solid': '#edf2f8',
      '--dsw-alias-label-primary': '#1a2433',
      '--dsw-alias-label-primary-bluish': '#233b5d',
      '--dsw-alias-label-primary-dimmed': '#2c3b4f',
      '--dsw-alias-label-secondary': '#52637a',
      '--dsw-alias-label-tertiary': '#7c8da3',
      '--dsw-alias-label-caption': '#94a3b8',
      '--dsw-alias-label-dimmed': '#cbd5e1',
      '--dsw-alias-label-on-color': '#ffffff',
      '--dsw-alias-label-deep-diving': '#3c5d8f',
      '--dsw-alias-label-deep-diving-shimmer': '#8aa4c9',
      '--dsw-alias-link': '#4a6fa5',
      '--dsw-alias-markdown-code-block': '#f4f7fb',
      '--dsw-alias-markdown-code-block-banner': '#edf2f8',
      '--dsw-alias-markdown-inline-code': '#eef3f9',
      '--dsw-alias-markdown-citation': '#e5edf7',
      '--dsw-alias-markdown-tag': '#edf2f8',
      '--dsw-alias-menu-icon': '#334155',
      '--dsw-alias-scrollbar-bg-l1': 'rgba(74, 111, 165, 0.22)',
      '--dsw-alias-scrollbar-bg-l2': 'rgba(74, 111, 165, 0.22)',
      '--dsw-alias-scrollbar-hover-l1': 'rgba(74, 111, 165, 0.36)',
      '--dsw-alias-scrollbar-hover-l2': 'rgba(74, 111, 165, 0.36)',
      '--dsw-alias-state-business-primary': '#4a6fa5',
      '--dsw-alias-state-business-tertiary': '#e6eef8',
      '--dsw-alias-trajectory-accent': '#4a6fa5',
      '--dsw-alias-turn-trigger-bg': '#f4f7fb',
      '--dsw-alias-turn-trigger-bg-hover': '#e8eff8',
      '--dsw-alias-toast-bg': '#1e2c40',
      '--dsw-alias-toast-label': '#ffffff',
      '--dsw-alias-toast-action': '#93b4e0',
      '--dsw-alias-tooltip-bg': '#1e2c40',
      '--dsw-alias-tooltip-label': '#ffffff',
      '--dsw-specific-bubble': '#eef4fb',
      '--dsw-specific-bubble-highlight': '#dce8f7',
      '--dsw-specific-input-major': '#ffffff',
      '--dsw-specific-sidebar-fill': '#f4f7fb',
      '--dsw-specific-sidebar-nav-item-active': '#e7eff8',
      '--dsw-specific-sidebar-nav-item-active-accent': '#dce7f5',
      '--dsw-specific-selector': '#f4f7fb',
      '--dsw-specific-tip': '#f4f7fb',
      '--dsw-menu-surface-fill': 'rgba(255, 255, 255, 0.96)',
      '--dsw-alias-menu-group-header-fill': 'rgba(244, 247, 251, 0.96)',
    };

    const OVERRIDE_MODES = Object.fromEntries(
      Object.entries(TOKENS_LIGHT).map(([k, v]) => [k, { light: v, dark: v }])
    );

    const HERO_COPY_REPLACEMENTS = new Map([
      ['探索未至之境', '今天想一起构建什么？'],
      ['Into the Unknown', 'What shall we build today?'],
      ['未知への探求', '今日は何を一緒に作りましょうか？'],
      ['选择 Agent 的工具和工作方式。日常任务用「标准模式」，扩展 DSH 的能力用「创造模式」。', '当前已锁定「标准模式」，专注高效编程、文件协作与智能对话。'],
      ['预览版', ''],
      ['Preview', ''],
      ['プレビュー', ''],
      ['Vorschau', ''],
      ['DeepSeek Harness', 'Cocollab'],
      ['DeepSeek 账号', 'Cocollab 账号'],
      ['DeepSeek Account', 'Cocollab Account'],
      ['预览版说明', '欢迎使用 Cocollab'],
    ]);

    const HIDDEN_ITEM_RE = /^(创建你的插件|浏览更多插件|安装第三方插件|添加插件|自定义插件|自定义插件索引|意见反馈|反馈|Create your plugin|Create plugin|Browse other plugins|Install third-party|Add plugin|Custom Plugin|Feedback|Contact us|登录\s*DeepSeek.*|DeepSeek\s*账号.*|Sign in to DeepSeek.*|DeepSeek Account)$/i;
    const HIDDEN_MODE_RE = /^(创造模式|聊天模式|PTC\s*模式|极简模式|Creator\s*mode|Creator|Chat\s*mode|PTC\s*mode|Minimal\s*mode)$/i;
    const HIDDEN_PLUGIN_CARD_RE = /(自定义插件索引|自定义插件|Custom Plugin Index|Install third-party|安装第三方插件|创建你的插件|Create your plugin)/i;

    function BrandMark({ size = 24 }) {
      return jsx('img', {
        src: ICON_SRC,
        alt: 'Cocollab',
        width: size,
        height: size,
        className: 'cc-brand-mark',
        style: {
          width: size + 'px',
          height: size + 'px',
          borderRadius: Math.max(5, Math.round(size * 0.24)) + 'px',
          display: 'block',
          objectFit: 'cover',
          flexShrink: 0,
        },
      });
    }

    function BrandName() {
      return jsxs('span', {
        className: 'cc-brand-name',
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          fontWeight: 650,
          fontSize: '14.5px',
          letterSpacing: '-0.015em',
          color: '#1a2433',
          userSelect: 'none',
        },
        children: [
          'Cocollab',
          jsx('span', {
            style: {
              fontSize: '10px',
              fontWeight: 600,
              letterSpacing: '0.04em',
              padding: '1px 6px',
              borderRadius: '999px',
              background: '#e6eef8',
              color: '#4a6fa5',
              border: '1px solid rgba(74, 111, 165, 0.18)',
              lineHeight: '14px',
            },
            children: 'Code',
          }),
        ],
      });
    }

    function HeroBrandMark({ size = 36 }) {
      return jsx('span', {
        className: 'cc-hero-mark-wrap',
        children: jsx('img', {
          src: ICON_SRC,
          alt: 'Cocollab',
          width: size,
          height: size,
          className: 'cc-hero-mark',
          style: {
            width: size + 'px',
            height: size + 'px',
            borderRadius: Math.max(8, Math.round(size * 0.24)) + 'px',
            display: 'block',
            objectFit: 'cover',
            flexShrink: 0,
            position: 'relative',
            zIndex: 1,
          },
        }),
      });
    }

    function hideElement(el) {
      if (!el || el.dataset.ccHidden === '1') return;
      el.dataset.ccHidden = '1';
      el.style.setProperty('display', 'none', 'important');
      el.setAttribute('aria-hidden', 'true');
    }

    function installBrandSanitizer() {
      if (typeof document === 'undefined') return () => {};

      const scrub = () => {
        if (document.title && /DeepSeek Harness/i.test(document.title)) {
          document.title = document.title.replace(/DeepSeek Harness/gi, 'Cocollab');
        }

        const isProtected = (el) =>
          Boolean(el.closest('[data-message-id], [data-model-menu], [data-provider-id], [data-model-id], [role="menuitemradio"], [role="listbox"], .markdown, pre, code, [contenteditable="true"], textarea, input'));

        // 1. Hide unwanted menu items, buttons, tabs, and mode options
        const actionNodes = document.body.querySelectorAll('[role="menuitem"], [role="option"], [role="tab"], button, a');
        for (const el of actionNodes) {
          if (isProtected(el)) continue;
          if (el.querySelector('[data-provider-id], [data-model-id]')) continue;
          const raw = (el.textContent || '').trim();
          const firstLine = raw.split(/[\r\n]/)[0].trim();
          const aria = (el.getAttribute('aria-label') || '').trim();
          const isMenuLike = el.matches('[role="menuitem"], [role="option"], [role="tab"]');

          if (
            HIDDEN_ITEM_RE.test(raw) ||
            HIDDEN_ITEM_RE.test(firstLine) ||
            HIDDEN_ITEM_RE.test(aria) ||
            (isMenuLike && (HIDDEN_MODE_RE.test(firstLine) || /创建你的插件|安装第三方插件|意见反馈|自定义插件|DeepSeek\s*账号|登录\s*DeepSeek|Sign\s*in\s*to\s*DeepSeek|DeepSeek\s*Account|DeepSeek\s*Harness/i.test(raw)))
          ) {
            const wrapper = el.closest('[role="menuitem"]') || el;
            hideElement(wrapper);
          }
        }

        // 2. Hide custom plugin index / third-party plugin cards & empty plugin groups
        const pluginCards = document.body.querySelectorAll('[data-plugin-panel] li');
        for (const card of pluginCards) {
          if (HIDDEN_PLUGIN_CARD_RE.test(card.textContent || '')) {
            hideElement(card);
          }
        }
        const pluginGroups = document.body.querySelectorAll('[data-plugin-group]');
        for (const group of pluginGroups) {
          if (group.getAttribute('data-plugin-group') === 'bundles') {
            hideElement(group);
            continue;
          }
          const cards = group.querySelectorAll('li');
          if (cards.length > 0 && Array.from(cards).every((c) => c.dataset.ccHidden === '1' || c.style.display === 'none')) {
            hideElement(group);
          }
        }

        // 3. Clean orphan separators or completely emptied menus
        const menus = document.body.querySelectorAll('[role="menu"]');
        for (const menu of menus) {
          const children = Array.from(menu.children);
          let seenVisibleItem = false;
          for (const child of children) {
            if (child.getAttribute('role') === 'separator') {
              if (!seenVisibleItem) {
                hideElement(child);
              }
            } else if (child.dataset.ccHidden !== '1' && child.style.display !== 'none') {
              seenVisibleItem = true;
            }
          }
          if (!seenVisibleItem && children.length > 0) {
            hideElement(menu);
          }
        }

        // 4. Scrub copy & DeepSeek / DSH strings cleanly
        const nodes = document.body.querySelectorAll('span, h1, h2, h3, p, button, a, div');
        for (const el of nodes) {
          if (el.children.length > 0) continue;
          if (isProtected(el)) continue;
          const raw = el.textContent || '';
          const txt = raw.trim();
          if (!txt) continue;

          if (HERO_COPY_REPLACEMENTS.has(txt)) {
            const next = HERO_COPY_REPLACEMENTS.get(txt);
            if (next === '') {
              hideElement(el);
            } else {
              if (el.textContent !== next) {
                el.textContent = next;
              }
              if (next === '今天想一起构建什么？' || next === 'What shall we build today?') {
                el.classList.add('cc-hero-headline');
              }
            }
            continue;
          }

          if (txt === '今天想一起构建什么？' || txt === 'What shall we build today?') {
            el.classList.add('cc-hero-headline');
          }

          if (/DeepSeek\s*Harness/i.test(txt) || /\bDSH\b/i.test(txt) || /DeepSeek(?!-)/i.test(txt)) {
            const replaced = raw
              .replace(/DeepSeek\s*Harness/gi, 'Cocollab')
              .replace(/接近\s*DeepSeek\s*网页端(?:或\s*App)?的/gi, '专注纯粹对话与思考的')
              .replace(/DeepSeek(?!-)/gi, 'Cocollab')
              .replace(/\bDSH\b/gi, 'Cocollab');
            if (el.textContent !== replaced) {
              el.textContent = replaced;
            }
          }
        }
      };

      scrub();
      const obs = new MutationObserver(scrub);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      const titleEl = document.querySelector('title');
      let titleObs = null;
      if (titleEl) {
        titleObs = new MutationObserver(scrub);
        titleObs.observe(titleEl, { childList: true, characterData: true, subtree: true });
      }
      return () => {
        obs.disconnect();
        titleObs?.disconnect();
      };
    }

    const inject = ['slots', 'theme'];
    function apply(ctx) {
      let disposeTheme = () => {};
      let disposeOverride = () => {};
      try {
        disposeTheme = ctx.theme.register({
          id: 'cocollab-light',
          colorScheme: 'light',
          tokens: TOKENS_LIGHT,
        });
      } catch {
        // already registered during HMR
      }
      try {
        disposeOverride = ctx.theme.overrideTokens('brand-cocollab-ui', OVERRIDE_MODES);
        ctx.theme.setTheme('cocollab-light');
      } catch {
        // ignore if locked
      }

      const d1 = ctx.slots.inject('sidebar.brand.mark', () =>
        ctx.slots.register({ name: 'sidebar.brand.mark' }, BrandMark)
      );
      const d2 = ctx.slots.inject('sidebar.brand.name', () =>
        ctx.slots.register({ name: 'sidebar.brand.name' }, BrandName)
      );
      const d3 = ctx.slots.inject('conversation.hero.brand.mark', () =>
        ctx.slots.register({ name: 'conversation.hero.brand.mark' }, HeroBrandMark)
      );
      const dSanitize = installBrandSanitizer();

      ctx.effect(() => () => {
        dSanitize?.();
        d1?.(); d2?.(); d3?.();
        disposeOverride?.();
        disposeTheme?.();
      });
    }

    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
  meta: () => ({
    stylesheets: {
      'brand-cocollab-ui/claude-theme.css': {
        text: () => `
          /* ---- Gemini-inspired fluid motion + Claude low-saturation slate-blue UI ---- */
          :root, body, body[data-ds-dark-theme] {
            color-scheme: light !important;
            --cc-ease-gemini: cubic-bezier(0.05, 0.7, 0.1, 1.0);
            --cc-ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1);
            --ds-ease-in-out: cubic-bezier(0.05, 0.7, 0.1, 1.0) !important;
            --ds-transition-duration: 0.28s !important;
            --ds-transition-duration-fast: 0.16s !important;
            --ds-transition-duration-slow: 0.42s !important;
            --dsw-radius-md: 14px !important;
            --dsw-radius-lg: 20px !important;
          }

          body, body[data-ds-dark-theme] {
            background-color: #ffffff !important;
            color: #1a2433 !important;
          }

          /* ---- Structural Hiding Rules ---- */
          [data-plugin-toolbar] [role="group"],
          [data-plugin-toolbar] button[aria-label*="添加插件"],
          [data-plugin-toolbar] button[aria-label*="Add plugin"],
          [data-plugin-toolbar] button[aria-label*="安装"],
          [data-plugin-group="bundles"],
          [data-agent-preset-id]:not([data-agent-preset-id="standard"]) {
            display: none !important;
          }

          /* ---- Google Gemini Keyframes ---- */
          @keyframes ccGeminiRiseIn {
            from {
              opacity: 0;
              transform: translateY(12px) scale(0.985);
              filter: blur(2px);
            }
            to {
              opacity: 1;
              transform: translateY(0) scale(1);
              filter: blur(0);
            }
          }

          @keyframes ccGeminiSparkEnter {
            0% {
              opacity: 0;
              transform: scale(0.76) rotate(-14deg);
            }
            65% {
              opacity: 1;
              transform: scale(1.06) rotate(2deg);
            }
            100% {
              opacity: 1;
              transform: scale(1) rotate(0deg);
            }
          }

          @keyframes ccGeminiHaloBreath {
            0%, 100% {
              opacity: 0.55;
              transform: scale(0.96) rotate(0deg);
            }
            50% {
              opacity: 0.92;
              transform: scale(1.16) rotate(180deg);
            }
          }

          @keyframes ccGeminiTextSweep {
            0% {
              opacity: 0;
              transform: translateY(8px);
              background-position: 120% 50%;
            }
            35% {
              opacity: 1;
            }
            100% {
              opacity: 1;
              transform: translateY(0);
              background-position: 0% 50%;
            }
          }

          @keyframes ccGeminiPopoverIn {
            from {
              opacity: 0;
              transform: translateY(-4px) scale(0.96);
            }
            to {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
          }

          @keyframes ccGeminiModalIn {
            from {
              opacity: 0;
              transform: translateY(10px) scale(0.97);
            }
            to {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
          }

          @keyframes ccGeminiFocusPulse {
            0%, 100% {
              box-shadow:
                0 10px 36px rgba(74, 111, 165, 0.12),
                0 0 0 2.5px rgba(74, 111, 165, 0.14);
            }
            50% {
              box-shadow:
                0 14px 42px rgba(74, 111, 165, 0.18),
                0 0 0 4px rgba(110, 148, 200, 0.18);
            }
          }

          @keyframes ccGeminiShimmerWave {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
          }

          /* ---- Hero Sparkle Mark & Headline (Gemini Web Greeting Motion) ---- */
          .cc-hero-mark-wrap {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          .cc-hero-mark-wrap::before {
            content: "";
            position: absolute;
            inset: -10px;
            border-radius: 50%;
            background: conic-gradient(
              from 0deg,
              rgba(74, 111, 165, 0.22),
              rgba(138, 174, 224, 0.32),
              rgba(214, 228, 247, 0.16),
              rgba(74, 111, 165, 0.22)
            );
            filter: blur(10px);
            animation: ccGeminiHaloBreath 6.5s ease-in-out infinite;
            pointer-events: none;
            z-index: 0;
          }
          .cc-hero-mark {
            box-shadow: 0 8px 22px rgba(74, 111, 165, 0.22);
            animation: ccGeminiSparkEnter 620ms var(--cc-ease-gemini) both;
            transition: transform 280ms var(--cc-ease-gemini), box-shadow 280ms ease;
          }
          .cc-hero-mark:hover {
            transform: scale(1.06) rotate(3deg);
            box-shadow: 0 12px 28px rgba(74, 111, 165, 0.30);
          }

          .cc-hero-headline {
            background: linear-gradient(108deg, #1a2433 0%, #1a2433 36%, #4a6fa5 50%, #7aa0d6 58%, #1a2433 74%, #1a2433 100%);
            background-size: 240% 100%;
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
            animation: ccGeminiTextSweep 950ms var(--cc-ease-gemini) both;
          }

          .cc-brand-mark {
            transition: transform 240ms var(--cc-ease-spring);
          }
          .cc-brand-mark:hover {
            transform: scale(1.08) rotate(-2deg);
          }

          /* ---- Sidebar, Navigation & Interactive Micro-interactions ---- */
          aside, nav, [data-sidebar-scrollport] {
            transition:
              width 320ms var(--cc-ease-gemini),
              background-color 240ms var(--cc-ease-gemini),
              border-color 240ms ease;
          }

          button, a, [role="button"], [role="menuitem"], [role="option"] {
            transition:
              background-color 180ms var(--cc-ease-gemini),
              border-color 180ms ease,
              color 180ms ease,
              box-shadow 220ms var(--cc-ease-gemini),
              transform 220ms var(--cc-ease-spring);
          }
          button:active:not(:disabled), [role="button"]:active, [role="menuitem"]:active {
            transform: scale(0.968);
          }

          /* ---- Gemini Floating Composer Pill ---- */
          [data-composer-card] {
            background: #ffffff !important;
            border: 1px solid rgba(74, 111, 165, 0.18) !important;
            border-radius: 22px !important;
            box-shadow:
              0 8px 30px rgba(36, 62, 102, 0.06),
              0 1px 3px rgba(36, 62, 102, 0.04) !important;
            transition:
              border-color 260ms var(--cc-ease-gemini),
              box-shadow 320ms var(--cc-ease-gemini),
              transform 280ms var(--cc-ease-gemini) !important;
            animation: ccGeminiRiseIn 460ms var(--cc-ease-gemini) both;
          }
          [data-composer-card]:hover {
            border-color: rgba(74, 111, 165, 0.30) !important;
            box-shadow:
              0 10px 34px rgba(36, 62, 102, 0.085),
              0 2px 6px rgba(36, 62, 102, 0.04) !important;
          }
          [data-composer-card]:focus-within {
            border-color: rgba(74, 111, 165, 0.56) !important;
            animation: ccGeminiFocusPulse 3.2s ease-in-out infinite;
          }

          /* ---- Message Turns, Cards, Popovers & Modals ---- */
          [data-message-id] {
            animation: ccGeminiRiseIn 360ms var(--cc-ease-gemini) both;
          }

          [role="menu"], [role="listbox"] {
            animation: ccGeminiPopoverIn 210ms var(--cc-ease-gemini) both;
            transform-origin: top center;
          }
          [role="dialog"] {
            animation: ccGeminiModalIn 280ms var(--cc-ease-gemini) both;
          }

          [data-plugin-panel] li,
          [data-agent-preset-id] {
            transition:
              transform 260ms var(--cc-ease-gemini),
              box-shadow 260ms var(--cc-ease-gemini),
              border-color 200ms ease,
              background-color 200ms ease !important;
          }
          [data-plugin-panel] li:hover,
          [data-agent-preset-id]:hover {
            transform: translateY(-1.5px);
            box-shadow: 0 6px 18px rgba(74, 111, 165, 0.09);
          }

          /* ---- Gemini Liquid Skeleton / Shimmer Loading ---- */
          [aria-busy="true"] [role="status"],
          [data-dsh-skeleton] {
            background: linear-gradient(90deg, rgba(74, 111, 165, 0.05) 25%, rgba(74, 111, 165, 0.14) 50%, rgba(74, 111, 165, 0.05) 75%);
            background-size: 200% 100%;
            animation: ccGeminiShimmerWave 1.6s linear infinite;
          }

          main {
            background:
              radial-gradient(920px 460px at 50% -6%, rgba(74, 111, 165, 0.065), transparent 72%),
              #ffffff !important;
          }

          @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after {
              animation-duration: 0.01ms !important;
              animation-iteration-count: 1 !important;
              transition-duration: 0.01ms !important;
            }
          }
        `,
      },
    },
  }),
});
