window.__ModuleLoader__.load({
  id: 'brand-cocollab-ui',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const { jsx, jsxs } = require('react/jsx-runtime');
    const React = require('react');

    const ICON_SRC = 'data:image/png;base64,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';

    // Google AI Studio × Gemini Pure Graphite Dark palette (R≈G≈B neutral dark + soft white CTA + ice-blue accent)
    const TOKENS_LIGHT = {
      '--dsw-alias-bg-base': '#121213',
      '--dsw-alias-bg-layer-1': '#1C1C1E',
      '--dsw-alias-bg-layer-2': '#181818',
      '--dsw-alias-bg-layer-3': '#242426',
      '--dsw-alias-bg-overlay': '#242426',
      '--dsw-alias-bg-module-platform': '#181818',
      '--dsw-alias-bg-multi-select': '#2B2B2E',
      '--dsw-alias-bg-document-preview': '#1C1C1E',
      '--dsw-alias-bg-document-selection': 'rgba(138, 180, 248, 0.24)',
      '--dsw-alias-bg-skeleton': 'rgba(255, 255, 255, 0.06)',
      '--dsw-alias-border-l1': 'rgba(255, 255, 255, 0.07)',
      '--dsw-alias-border-l2': 'rgba(255, 255, 255, 0.11)',
      '--dsw-alias-border-l3': 'rgba(255, 255, 255, 0.16)',
      '--dsw-alias-border-l4': 'rgba(255, 255, 255, 0.22)',
      '--dsw-alias-border-selected': '#8AB4F8',
      '--dsw-alias-brand-primary': '#EAEAEA',
      '--dsw-alias-brand-primary-invert': '#121213',
      '--dsw-alias-brand-primary-new-colorprimary-new-color': '#EAEAEA',
      '--dsw-alias-brand-text': '#8AB4F8',
      '--dsw-alias-button-primary-fill': '#EAEAEA',
      '--dsw-alias-button-primary-hover': '#FFFFFF',
      '--dsw-alias-button-primary-dimmed': '#2B2B2E',
      '--dsw-alias-button-info-fill': '#383E50',
      '--dsw-alias-button-info-hover': '#434A60',
      '--dsw-alias-button-elevated-fill': '#1F2022',
      '--dsw-alias-button-floating-fill': '#242426',
      '--dsw-alias-button-floating-hover': '#2B2B2E',
      '--dsw-alias-button-ghost-active-fill': '#2B2B2E',
      '--dsw-alias-button-ghost-active-hover': '#343438',
      '--dsw-alias-button-ghost-active-border': 'rgba(255, 255, 255, 0.16)',
      '--dsw-alias-button-contrast-fill': '#EAEAEA',
      '--dsw-alias-card-fill': '#1C1C1E',
      '--dsw-alias-card-fill-hover': '#242426',
      '--dsw-alias-card-tile-fill': 'rgba(30, 30, 32, 0.92)',
      '--dsw-alias-interactive-bg-hover': 'rgba(255, 255, 255, 0.06)',
      '--dsw-alias-interactive-bg-active': 'rgba(255, 255, 255, 0.10)',
      '--dsw-alias-interactive-bg-hover-accent': 'rgba(138, 180, 248, 0.14)',
      '--dsw-alias-interactive-bg-hover-solid': '#2B2B2E',
      '--dsw-alias-label-primary': '#ECECEC',
      '--dsw-alias-label-primary-bluish': '#ECECEC',
      '--dsw-alias-label-primary-dimmed': '#D0D0D4',
      '--dsw-alias-label-secondary': '#9E9E9E',
      '--dsw-alias-label-tertiary': '#6E6E73',
      '--dsw-alias-label-caption': '#6E6E73',
      '--dsw-alias-label-dimmed': '#48484C',
      '--dsw-alias-label-on-color': '#121213',
      '--dsw-alias-label-deep-diving': '#8AB4F8',
      '--dsw-alias-label-deep-diving-shimmer': '#B9D4FF',
      '--dsw-alias-link': '#8AB4F8',
      '--dsw-alias-markdown-code-block': '#1C1C1E',
      '--dsw-alias-markdown-code-block-banner': '#242426',
      '--dsw-alias-markdown-inline-code': '#242426',
      '--dsw-alias-markdown-citation': '#253047',
      '--dsw-alias-markdown-tag': '#242426',
      '--dsw-alias-menu-icon': '#9E9E9E',
      '--dsw-alias-scrollbar-bg-l1': 'rgba(255, 255, 255, 0.14)',
      '--dsw-alias-scrollbar-bg-l2': 'rgba(255, 255, 255, 0.14)',
      '--dsw-alias-scrollbar-hover-l1': 'rgba(255, 255, 255, 0.24)',
      '--dsw-alias-scrollbar-hover-l2': 'rgba(255, 255, 255, 0.24)',
      '--dsw-alias-state-business-primary': '#8AB4F8',
      '--dsw-alias-state-business-tertiary': '#253047',
      '--dsw-alias-trajectory-accent': '#8AB4F8',
      '--dsw-alias-turn-trigger-bg': '#1C1C1E',
      '--dsw-alias-turn-trigger-bg-hover': '#242426',
      '--dsw-alias-toast-bg': '#2B2B2E',
      '--dsw-alias-toast-label': '#ECECEC',
      '--dsw-alias-toast-action': '#8AB4F8',
      '--dsw-alias-tooltip-bg': '#2B2B2E',
      '--dsw-alias-tooltip-label': '#ECECEC',
      '--dsw-specific-bubble': '#242426',
      '--dsw-specific-bubble-highlight': '#2B2B2E',
      '--dsw-specific-input-major': '#1F2022',
      '--dsw-specific-sidebar-fill': '#181818',
      '--dsw-specific-sidebar-nav-item-active': '#2A2A2A',
      '--dsw-specific-sidebar-nav-item-active-accent': '#2F2F33',
      '--dsw-specific-selector': '#242426',
      '--dsw-specific-tip': '#1C1C1E',
      '--dsw-menu-surface-fill': 'rgba(28, 28, 30, 0.98)',
      '--dsw-alias-menu-group-header-fill': 'rgba(28, 28, 30, 0.96)',
    };

    const OVERRIDE_MODES = Object.fromEntries(
      Object.entries(TOKENS_LIGHT).map(([k, v]) => [k, { light: v, dark: v }])
    );

    const HERO_COPY_REPLACEMENTS = new Map([
      ['描述你想要构建的内容, / 调用指令, @ 文件或对话', '直接告诉我你想在当前工作区做什么，或拖入文件…'],
      ['探索未至之境', '今天在哪个工作区开始？'],
      ['Into the Unknown', 'What would you like to learn?'],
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

    const HIDDEN_ITEM_RE = /^(创建你的插件|浏览更多插件|安装第三方插件|添加插件|自定义插件|自定义插件索引|意见反馈|反馈|标准模式|切换模式|选择模式|模式|Create your plugin|Create plugin|Browse other plugins|Install third-party|Add plugin|Custom Plugin|Feedback|Contact us|Standard\s*mode|Switch\s*mode|Select\s*mode|Mode|登录\s*DeepSeek.*|DeepSeek\s*账号.*|Sign in to DeepSeek.*|DeepSeek Account)$/i;
    const HIDDEN_MODE_RE = /^(标准模式|创造模式|聊天模式|PTC\s*模式|极简模式|Standard\s*mode|Creator\s*mode|Creator|Chat\s*mode|PTC\s*mode|Minimal\s*mode)$/i;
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
      return jsx('span', {
        className: 'cc-brand-name',
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          fontWeight: 600,
          fontSize: '14px',
          letterSpacing: '-0.015em',
          color: '#ECECEC',
          userSelect: 'none',
        },
        children: 'Cocollab',
      });
    }

    function isCuaCapableModelLabel(label) {
      const s = String(label || '').trim();
      if (!s || /(image|nano-banana|dall-e|flux|imagen|mj_)/i.test(s)) return false;
      return /(deepseek[-\s]*(?:v4\.1[-\s]*)?flash|gemini[-\s]*(?:4|3\.5)|claude[-\s]*(?:3\.5|3\.7|4)|gpt[-\s]*(?:4o|4\.1|5|6)|\bo[134]\b)/i.test(s);
    }

    function detectActiveModelLabel() {
      if (typeof document === 'undefined') return '';
      const composer = document.querySelector('[data-composer-card]') || document;
      const triggerLabels = composer.querySelectorAll('button[aria-haspopup="menu"] [data-model-id]');
      for (const el of triggerLabels) {
        if (el.closest('[data-cc-cua-pill]')) continue;
        const txt = (el.textContent || '').trim();
        if (txt) return el.dataset.modelId || txt;
      }
      const checkedModel = document.querySelector('[data-model-menu] [role="menuitemradio"][aria-checked="true"]');
      if (checkedModel) {
        const title = (checkedModel.getAttribute('title') || checkedModel.textContent || '').trim();
        if (title) return title;
      }
      return '';
    }

    function CuaControlPill() {
      const [userEnabled, setUserEnabled] = React.useState(true);
      const [serverModel, setServerModel] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [modelLabel, setModelLabel] = React.useState(() => detectActiveModelLabel());
      const [tip, setTip] = React.useState('');

      React.useEffect(() => {
        let alive = true;
        let lastReported = '';
        const pull = () => {
          fetch('/api/cocollab/cua', { credentials: 'same-origin' })
            .then((r) => r.json())
            .then((d) => {
              if (!alive || !d) return;
              if (typeof d.enabled === 'boolean') setUserEnabled(d.enabled);
              if (typeof d.activeModel === 'string') setServerModel(d.activeModel);
            })
            .catch(() => {});
        };
        pull();

        const syncLabel = () => {
          const next = detectActiveModelLabel();
          if (next) {
            setModelLabel((prev) => (prev === next ? prev : next));
            if (next !== lastReported) {
              lastReported = next;
              fetch('/api/cocollab/cua', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activeModel: next }),
              })
                .then((r) => r.json())
                .then((d) => {
                  if (alive && d && typeof d.activeModel === 'string') {
                    setServerModel(d.activeModel);
                  }
                })
                .catch(() => {});
            }
          }
        };
        syncLabel();
        const obs = new MutationObserver(syncLabel);
        obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-checked'] });
        const pollTimer = setInterval(() => {
          syncLabel();
          pull();
        }, 1200);
        return () => {
          alive = false;
          clearInterval(pollTimer);
          obs.disconnect();
        };
      }, []);

      const effectiveLabel = modelLabel || serverModel;
      const supported = isCuaCapableModelLabel(effectiveLabel);
      const active = supported && userEnabled;

      const handleClick = async () => {
        if (busy) return;
        if (!supported) {
          setTip('当前模型不支持，请切换至 DeepSeek Flash / Gemini 4');
          setTimeout(() => setTip(''), 2600);
          return;
        }
        setBusy(true);
        try {
          const next = !userEnabled;
          const resp = await fetch('/api/cocollab/cua', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: next }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data.ok) {
            setUserEnabled(Boolean(data.enabled));
            setTip(data.enabled ? '电脑操控已开启' : '电脑操控已关闭');
            setTimeout(() => setTip(''), 1800);
          }
        } finally {
          setBusy(false);
        }
      };

      const dotColor = !supported ? '#cbd5e1' : active ? '#4a6fa5' : '#94a3b8';
      const titleText = !supported
        ? `当前模型（${effectiveLabel || '未知'}）不支持电脑操控，请切换至 DeepSeek Flash / Gemini 4 系列`
        : active
          ? `当前模型（${effectiveLabel}）支持电脑操控 · 点击关闭`
          : `当前模型（${effectiveLabel}）支持电脑操控 · 点击开启`;

      if (!supported) return null;
      return jsxs('span', {
        'data-cc-cua-pill': '',
        style: { position: 'relative', display: 'inline-flex', alignItems: 'center' },
        children: [
          jsxs('button', {
            type: 'button',
            onClick: handleClick,
            disabled: busy,
            title: titleText,
            'aria-pressed': active,
            className: 'cc-cua-pill ' + (active ? 'is-on' : supported ? 'is-off' : 'is-unsupported'),
            children: [
              jsx('span', {
                className: 'cc-cua-dot',
                style: { backgroundColor: dotColor },
                'aria-hidden': 'true',
              }),
              jsx('span', {
                children: '电脑操控',
              }),
            ],
          }),
          tip
            ? jsx('span', {
                className: 'cc-cua-tip',
                role: 'status',
                children: tip,
              })
            : null,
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

    function rewriteThinkingLabel(str) {
      if (!/深度求索中|Deep\s*diving|深掘り中|Razonamiento profundo|Réflexion approfondie|Gründliches Nachdenken|Глубокое размышление|Raciocínio profundo/i.test(str)) {
        return str;
      }
      let out = str.replace(
        /^(深度求索中|Deep\s*diving|深掘り中|Razonamiento profundo|Réflexion approfondie|Gründliches Nachdenken|Глубокое размышление|Raciocínio profundo)/i,
        'Thinking'
      );
      out = out.replace(
        /^Thinking[，,\s]*(?:用时\s*|for\s+|の間深く分析中\s*|durante\s+|depuis\s+|seit\s+|в течение\s+|há\s+)?/i,
        (m) => (m.trim().toLowerCase() === 'thinking' ? 'Thinking' : 'Thinking · ')
      );
      return out.replace(/\s*·{3,}\s*$/, '').trim() || 'Thinking';
    }

    function installBrandSanitizer() {
      if (typeof document === 'undefined') return () => {};

      let healthMap = {};
      const applyHealthDots = () => {
        const menuItems = document.querySelectorAll('[data-model-menu] [role="menuitemradio"]');
        for (const item of menuItems) {
          if (item.hasAttribute('data-cc-img-model-choice')) continue;
          const provId = item.querySelector('[data-provider-id]')?.dataset.providerId || '';
          const nameEl = item.querySelector('.cc-model-name');
          if (provId.startsWith('teamapi-')) {
            let dot = item.querySelector('.cc-health-dot');
            if (!dot) {
              dot = document.createElement('span');
              if (nameEl && nameEl.parentElement) nameEl.parentElement.insertBefore(dot, nameEl);
              else item.prepend(dot);
            }
            const cls = 'cc-health-dot is-team';
            if (dot.className !== cls) dot.className = cls;
            if (dot.getAttribute('title') !== '使用团队模型 API 额度') dot.setAttribute('title', '使用团队模型 API 额度');
            continue;
          }
          const rawId = item.querySelector('[data-model-id]')?.dataset.modelId || item.dataset.ccModelId || (nameEl ? nameEl.textContent : item.textContent || '').split(' · ')[0].trim();
          if (!rawId) continue;
          const info = healthMap[rawId] || { status: 'unknown', label: '近期暂无调用记录' };
          const status = info.status || 'unknown';
          const tip = info.label || '近期暂无调用记录';
          let dot = item.querySelector('.cc-health-dot');
          if (!dot) {
            dot = document.createElement('span');
            if (nameEl && nameEl.parentElement) {
              nameEl.parentElement.insertBefore(dot, nameEl);
            } else {
              item.prepend(dot);
            }
          }
          const cls = `cc-health-dot is-${status}`;
          if (dot.className !== cls) dot.className = cls;
          if (dot.getAttribute('title') !== tip) dot.setAttribute('title', tip);
        }
      };

      const fetchHealth = () => {
        fetch('/api/cocollab/model-health', { credentials: 'same-origin' })
          .then((r) => r.json())
          .then((d) => {
            if (d && d.ok && d.models) {
              healthMap = d.models;
              applyHealthDots();
            }
          })
          .catch(() => {});
      };
      fetchHealth();

      const scrub = () => {
        if (document.title && /DeepSeek Harness/i.test(document.title)) {
          document.title = document.title.replace(/DeepSeek Harness/gi, 'Cocollab');
        }

        const isProtected = (el) =>
          Boolean(el.closest('[data-message-id], [data-model-menu], [data-provider-id], [data-model-id], [data-cc-team-dock], [data-cc-unified-footer], [data-cc-account-popover], [data-cc-settings-section], [data-cc-top-dock], [data-cc-dock-popover], [data-cc-img-model-opt], [data-cc-img-model-pane], [role="menuitemradio"], [role="listbox"], .markdown, pre, code, [contenteditable="true"], textarea, input'));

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

        // 3b. Rewrite TextShimmer data-shimmer-text attributes (decorative sweep layer)
        const shimmerNodes = document.body.querySelectorAll('[data-shimmer-text]');
        for (const sn of shimmerNodes) {
          const val = sn.getAttribute('data-shimmer-text') || '';
          const nextVal = rewriteThinkingLabel(val);
          if (nextVal !== val) {
            sn.setAttribute('data-shimmer-text', nextVal);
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
              if (next === '今天在哪个工作区开始？' || next === 'What would you like to learn?') {
                el.classList.add('cc-hero-headline');
              }
            }
            continue;
          }

          if (txt === '今天在哪个工作区开始？' || txt === 'What would you like to learn?') {
            el.classList.add('cc-hero-headline');
          }

          // Normalize DeepSeek thinking indicator -> "Thinking" / "Thinking · 3s"
          const nextThinking = rewriteThinkingLabel(txt);
          if (nextThinking !== txt) {
            if (el.textContent !== nextThinking) {
              el.textContent = nextThinking;
            }
            continue;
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

        // Split "model-id · price" in model picker menu so model name stays left and price aligns right.
        const menuItems = document.querySelectorAll('[data-model-menu] [role="menuitemradio"]');
        for (const item of menuItems) {
          if (item.dataset.ccPriceAligned === '1') continue;
          const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
          let targetNode = null;
          let tn;
          while ((tn = walker.nextNode())) {
            const tv = tn.nodeValue || '';
            if (/\s·\s(?:约¥[\d./]+(?:\/M|\/张|\/次)|免费)\s*$/.test(tv)) {
              targetNode = tn;
              break;
            }
          }
          if (!targetNode) continue;
          const fullText = (targetNode.nodeValue || '').trim();
          const sepIdx = fullText.lastIndexOf(' · ');
          if (sepIdx <= 0) continue;
          const modelName = fullText.slice(0, sepIdx).trim();
          const priceText = fullText.slice(sepIdx + 3).trim();
          const parent = targetNode.parentElement;
          if (!parent) continue;
          item.dataset.ccModelId = item.querySelector("[data-model-id]")?.dataset.modelId || modelName;
          parent.classList.add('cc-model-row');
          const nameSpan = document.createElement('span');
          nameSpan.className = 'cc-model-name';
          nameSpan.textContent = modelName;
          const priceSpan = document.createElement('span');
          priceSpan.className = 'cc-model-price' + (priceText === '免费' ? ' is-free' : '');
          priceSpan.textContent = priceText;
          targetNode.replaceWith(nameSpan, priceSpan);
          item.dataset.ccPriceAligned = '1';
        }
        applyHealthDots();

        // 5. Enhance Markdown inline figures with clean auto-captions when descriptive alt text is provided
        const imgBtns = document.querySelectorAll('[data-message-id] [class*="G5Nw3G_imageButton"]');
        for (const btn of imgBtns) {
          if (btn.dataset.ccFigDone === '1') continue;
          const img = btn.querySelector('img');
          if (!img) continue;
          btn.dataset.ccFigDone = '1';
          const alt = String(img.getAttribute('alt') || '').trim();
          const isGeneric = !alt || /^(?:image|img|generated image|photo|picture|screenshot|图|图片|\S+\.(?:png|jpe?g|webp|gif|svg))$/i.test(alt);
          const p = btn.parentElement;
          const isMultiImgRow = p && p.querySelectorAll('[class*="G5Nw3G_imageButton"]').length > 1;
          if (isMultiImgRow && p) p.classList.add('cc-fig-row');
          if (!isGeneric && !isMultiImgRow) {
            const nextEl = btn.nextElementSibling || p?.nextElementSibling;
            const nextText = (nextEl?.textContent || '').trim();
            const alreadyCaptioned = nextEl && (nextEl.classList?.contains('cc-fig-cap') || (nextText.length <= 80 && /^(?:图\s*\d+|figure\s*\d+|fig\.\s*\d+)/i.test(nextText)));
            if (!alreadyCaptioned) {
              const cap = document.createElement('span');
              cap.className = 'cc-fig-cap';
              cap.textContent = alt;
              btn.insertAdjacentElement('afterend', cap);
            }
          }
        }
      };

      scrub();
      let lastSyncedModel = '';
      const reportActiveModel = (name) => {
        const clean = String(name || '').trim();
        if (!clean || clean === lastSyncedModel) return;
        lastSyncedModel = clean;
        fetch('/api/cocollab/cua', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ activeModel: clean }),
        }).catch(() => {});
      };
      const onModelMenuClick = (ev) => {
        const opt = ev.target && ev.target.closest ? ev.target.closest('[data-model-menu] [role="menuitemradio"]') : null;
        if (!opt) return;
        const m = (opt.getAttribute('title') || opt.textContent || '').trim();
        if (m) reportActiveModel(m);
      };
      document.addEventListener('click', onModelMenuClick, true);

      const syncModelFromDom = () => {
        const cur = detectActiveModelLabel();
        if (cur) reportActiveModel(cur);
      };
      const obs = new MutationObserver(() => {
        scrub();
        syncModelFromDom();
      });
      obs.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-shimmer-text', 'aria-checked'],
      });
      const titleEl = document.querySelector('title');
      let titleObs = null;
      if (titleEl) {
        titleObs = new MutationObserver(() => {
          scrub();
          syncModelFromDom();
        });
        titleObs.observe(titleEl, { childList: true, characterData: true, subtree: true });
      }
      const domPoll = setInterval(syncModelFromDom, 1000);
      const healthPoll = setInterval(fetchHealth, 30000);
      syncModelFromDom();
      return () => {
        clearInterval(domPoll);
        clearInterval(healthPoll);
        document.removeEventListener('click', onModelMenuClick, true);
        obs.disconnect();
        titleObs?.disconnect();
      };
    }


    // Mount into the DSH slot tree. Private data and actions stay in the isolated preload.
    function DesktopSeat({kind, wide=true}) {
      const ref=React.useRef(null);
      React.useLayoutEffect(()=>{
        const node=ref.current;
        const mount=()=>node.dispatchEvent(new Event('cocollab:mount',{bubbles:true}));
        mount();
        if(kind!=='study')return;
        const observer=new ResizeObserver(()=>{if(node.clientWidth)mount()});
        observer.observe(node);
        return ()=>observer.disconnect();
      },[kind,wide]);
      return jsx('div',{ref,'data-cocollab-seat':kind,'data-wide':wide?'yes':'no',
        style:kind==='study'?{width:'100%',height:'100%',minHeight:0,overflow:'hidden'}:
          kind==='sidebar'?{flex:1,minWidth:0}:{display:'inline-flex',alignItems:'center'}});
    }
    function installDesktop(ctx) {
      const registrations=[];
      function mount(name,component,props={}) {
        registrations.push(ctx.slots.inject(name,()=>ctx.slots.register({name,...props},component)));
      }
      mount('sidebar.footer.action',({wide})=>jsx(DesktopSeat,{kind:'sidebar',wide}),{id:'cocollab.sidebar',order:-100});
      mount('conversation.hero.options',()=>jsx(DesktopSeat,{kind:'hero'}),{id:'cocollab.hero',order:-50});

      // ---- Shared Team Model Status Store & Workspace Sync ----
      const teamListeners = new Set();
      let teamStatus = { activeTeamId: '', activeTeamName: '', activeWorkspacePath: '', providers: [], quota: null, lastErrors: {} };
      let teamStatusSeq = 0;
      const emitTeamStatus = () => {
        for (const fn of teamListeners) {
          try { fn(); } catch {}
        }
      };
      const subscribeTeamStatus = (fn) => {
        teamListeners.add(fn);
        return () => teamListeners.delete(fn);
      };
      const getTeamStatus = () => teamStatus;
      const applyTeamStatus = (d, seq) => {
        if (!d || !d.ok || seq < teamStatusSeq) return;
        teamStatus = {
          activeTeamId: d.activeTeamId || '',
          activeTeamName: d.activeTeamName || '',
          activeWorkspacePath: d.activeWorkspacePath || '',
          providers: Array.isArray(d.providers) ? d.providers : [],
          quota: d.quota || null,
          lastErrors: d.lastErrors || {},
        };
        emitTeamStatus();
      };
      const pullTeamStatus = () => {
        const mySeq = ++teamStatusSeq;
        return fetch('/api/cocollab/team-models/status', { credentials: 'same-origin' })
          .then((r) => r.json())
          .then((d) => applyTeamStatus(d, mySeq))
          .catch(() => {});
      };

      let lastSyncedWsPath = '';
      const syncTeamContext = async ({ teamId = '', teamName = '', workspacePath = '', force = false } = {}) => {
        const mySeq = ++teamStatusSeq;
        try {
          const resp = await fetch('/api/cocollab/team-models/context', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ teamId, teamName, workspacePath, force }),
          });
          const d = await resp.json().catch(() => null);
          applyTeamStatus(d, mySeq);
          const md = ctx.get?.('modelDirectories') || ctx.modelDirectories;
          if (md?.catalog?.refresh) md.catalog.refresh();
        } catch {}
      };

      const onSyncTeamModelsEvent = (ev) => {
        try {
          const detail = JSON.parse(ev.detail || '{}');
          syncTeamContext(detail);
        } catch {}
      };
      document.addEventListener('collab:syncTeamModels', onSyncTeamModelsEvent);
      pullTeamStatus();
      const statusPoll = setInterval(pullTeamStatus, 15000);
      registrations.push(
        () => document.removeEventListener('collab:syncTeamModels', onSyncTeamModelsEvent),
        () => clearInterval(statusPoll)
      );

      const parseTeamProvider = (providerId) => {
        const s = String(providerId || '');
        if (!s.startsWith('teamapi-')) return null;
        const rest = s.slice('teamapi-'.length);
        const sep = rest.indexOf('--');
        if (sep <= 0) return null;
        const teamId = rest.slice(0, sep);
        const connId = rest.slice(sep + 2);
        return teamId && connId ? { teamId, connId } : null;
      };

      const findTeamModelMeta = (providerId, modelId, statusSnap = teamStatus) => {
        const pv = (statusSnap?.providers || []).find((p) => p.providerId === providerId);
        if (!pv) return null;
        const mdl = (pv.models || []).find((m) => m.id === modelId) || null;
        return { provider: pv, model: mdl };
      };

      function ModelLabel({ provider, model, placement }) {
        const tState = React.useSyncExternalStore(subscribeTeamStatus, getTeamStatus);
        if (provider?.id && String(provider.id).startsWith('teamapi-')) {
          const label = model.name || model.id;
          const meta = findTeamModelMeta(provider.id, model.id, tState);
          const caps = meta?.model?.capabilities;
          const capList = [];
          if (caps?.tools) capList.push('工具');
          if (caps?.thinking) capList.push('思考');
          if (caps?.image) capList.push('识图');
          const tip = meta?.model
            ? `${meta.provider.groupLabel} · ${meta.model.modelId}${capList.length ? '（' + capList.join('/') + '）' : ''}`
            : label;
          if (placement === 'trigger') {
            return jsxs('span', {
              className: 'cc-team-trigger',
              title: `${tip} · 使用团队额度`,
              children: [
                jsx('span', { className: 'cc-team-trigger-name', children: label }),
                jsx('span', { className: 'cc-team-tag', children: '团队额度' }),
              ],
            });
          }
          return jsxs('span', {
            className: 'cc-model-row',
            title: tip,
            children: [
              jsx('span', {
                className: 'cc-health-dot is-team',
                title: '使用团队模型 API 额度',
              }),
              jsx('span', { className: 'cc-model-name', children: label }),
              jsx('span', {
                className: 'cc-model-price is-team',
                children: capList.length ? `团队 · ${capList.join('/')}` : '团队额度',
              }),
            ],
          });
        }
        const label=model.id==='free-auto'?'免费自动':model.name||model.id;
        if(placement==='trigger')return jsx('span',{title:label,children:label.split(' · ')[0]});
        return jsx('span',{title:model.id,children:label});
      }

      mount('conversation.input.model.label', ModelLabel);

      // Team Model Dock: first-use disclosure ("使用团队额度" + provider data handling),
      // unavailable model warning on workspace switch/session restore/disable/revocation, and error banner.
      function TeamModelDock({ sessionId, directory, loadDirectory }) {
        const dirState = React.useSyncExternalStore(
          (fn) => directory.subscribe(fn),
          () => directory.getSnapshot()
        );
        const tState = React.useSyncExternalStore(subscribeTeamStatus, getTeamStatus);
        const [ackNonce, setAckNonce] = React.useState(0);
        const [dismissedErrAt, setDismissedErrAt] = React.useState(0);

        const cur = dirState?.current;
        const isTeam = Boolean(cur?.provider && String(cur.provider).startsWith('teamapi-'));
        const meta = isTeam ? findTeamModelMeta(cur.provider, cur.model, tState) : null;

        React.useEffect(() => {
          if (dirState?.status === 'idle' && typeof loadDirectory === 'function') {
            loadDirectory();
          }
        }, [dirState?.status, loadDirectory]);

        React.useEffect(() => {
          if (isTeam && !meta) {
            pullTeamStatus();
          }
        }, [isTeam, cur?.provider, cur?.model, Boolean(meta)]);

        const sessErr = sessionId ? tState.lastErrors?.[sessionId] : null;
        const showErr = Boolean(sessErr && sessErr.at > dismissedErrAt);

        if (!isTeam && !showErr) return null;

        if (isTeam && dirState.routable === false && dirState.status === 'ready') {
          return jsxs('div', {
            className: 'cc-team-dock is-warn',
            role: 'alert',
            'data-cc-team-dock': 'unavailable',
            children: [
              jsx('span', { className: 'cc-team-dock-tag is-warn', children: '团队模型不可用' }),
              jsx('span', {
                className: 'cc-team-dock-text',
                children:
                  '当前会话此前使用的团队模型已不可用（可能因切换工作区、API/模型停用或成员权限变更）。不会自动切换至平台付费、个人付费或其他团队渠道，请点击下方模型选择器主动重选。',
              }),
            ],
          });
        }

        if (showErr) {
          return jsxs('div', {
            className: 'cc-team-dock is-warn',
            role: 'alert',
            'data-cc-team-dock': 'error',
            children: [
              jsx('span', { className: 'cc-team-dock-tag is-warn', children: '团队渠道提示' }),
              jsx('span', {
                className: 'cc-team-dock-text',
                children: `${sessErr.message}${sessErr.message.includes('不会自动') ? '' : '（不会自动切换至平台付费、个人付费或其他团队渠道，请主动重选模型）'}`,
              }),
              jsx('button', {
                type: 'button',
                className: 'cc-team-dock-btn',
                onClick: () => setDismissedErrAt(sessErr.at),
                children: '知道了',
              }),
            ],
          });
        }

        if (isTeam && dirState.routable === true) {
          const parsed = parseTeamProvider(cur.provider);
          const teamId = meta?.provider?.teamId || parsed?.teamId || '';
          const connId = meta?.provider?.connId || parsed?.connId || '';
          if (!teamId || !connId) return null;
          const catalogGroup = (dirState.groups || []).find((g) => g.id === cur.provider);
          const groupLabel = meta?.provider?.groupLabel || catalogGroup?.name || '团队模型';
          const ackKey = `cocollab_team_api_ack:${teamId}:${connId}`;
          let acknowledged = false;
          try {
            acknowledged = localStorage.getItem(ackKey) === '1';
          } catch {}
          void ackNonce;
          if (!acknowledged) {
            return jsxs('div', {
              className: 'cc-team-dock is-info',
              role: 'status',
              'data-cc-team-dock': 'first-use',
              children: [
                jsx('span', { className: 'cc-team-dock-tag is-info', children: '使用团队额度' }),
                jsx('span', {
                  className: 'cc-team-dock-text',
                  children: `当前使用「${groupLabel}」团队额度，对话内容将由该团队配置的模型供应商处理，不消耗个人平台余额或免费额度；失败时不会自动走平台或个人付费渠道。`,
                }),
                jsx('button', {
                  type: 'button',
                  className: 'cc-team-dock-btn',
                  onClick: () => {
                    try { localStorage.setItem(ackKey, '1'); } catch {}
                    setAckNonce((n) => n + 1);
                  },
                  children: '我知道了',
                }),
              ],
            });
          }
        }
        return null;
      }

      const modelDirs = ctx.get?.('modelDirectories') || ctx.modelDirectories;
      if (modelDirs) {
        registrations.push(
          ctx.slots.inject('conversation.input.dock', () =>
            ctx.slots.register(
              {
                name: 'conversation.input.dock',
                id: 'cocollab.team-model-dock',
                order: -10,
                inject: (sessionId) => {
                  const dir = modelDirs.directoryFor(sessionId);
                  return {
                    directory: dir.store,
                    loadDirectory: () => { dir.load().catch(() => {}); },
                  };
                },
              },
              TeamModelDock
            )
          )
        );
      }
      mount('conversation.input.left',()=>jsx(DesktopSeat,{kind:'tools'}),{id:'cocollab.tools',order:-50});

      const current=ctx.uiSession.adapter.current;
      const emit=(name,value)=>document.dispatchEvent(new CustomEvent('collab:'+name,{detail:JSON.stringify(value)}));
      const normPath=p=>String(p||'').replace(/[\\/]+$/,'').replace(/\\/g,'/').toLowerCase();
      let prevState='';
      const publish=()=>{
        const sessions=ctx.sessions.list.getSnapshot(), work=ctx.workspaces.list.getSnapshot();
        const activeSessionId=current.getSnapshot().key||'';
        const workspaces=work.items.map(w=>({
          workspaceId:w.workspaceId,
          path:w.path,
          title:w.title,
          sessionIds:(w.sessionIds||[]).filter(sid=>!work.archivedSessionIds.includes(sid)),
        }));
        const activeWs=workspaces.find(w=>w.sessionIds.includes(activeSessionId))||workspaces[0]||null;
        const rows=[];
        for(const w of workspaces){
          for(const sid of w.sessionIds){
            const s=sessions.byId[sid];
            if(!s)continue;
            rows.push({
              id:sid,
              workspaceId:w.workspaceId,
              workspacePath:w.path,
              title:s.displayTitle||'新对话',
              blank:!!s.blank,
            });
          }
        }
        document.documentElement.dataset.courseSession=activeSessionId;
        document.documentElement.dataset.activeWorkspacePath=activeWs?.path||'';
        const nextWsPath = activeWs?.path || '';
        if (normPath(nextWsPath) !== normPath(lastSyncedWsPath)) {
          lastSyncedWsPath = nextWsPath;
          syncTeamContext({ workspacePath: nextWsPath, force: true });
        }
        const payload={activeSessionId,activeWorkspacePath:activeWs?.path||'',workspaces,rows};
        const serialized=JSON.stringify(payload);
        if(serialized!==prevState){prevState=serialized;emit('state',payload);}
      };

      const openWorkspace=async e=>{
        const {dir,title,forceNewSession,initialPrompt}=JSON.parse(e.detail||'{}');
        if(!dir)return;
        try{
          const targetNorm=normPath(dir);
          let ws=ctx.workspaces.list.getSnapshot().items.find(w=>normPath(w.path)===targetNorm);
          if(!ws){
            ws=await ctx.workspaces.create({path:dir});
            if(title && ws?.workspaceId){
              try{await ctx.workspaces.rename(ws.workspaceId,title);}catch{}
            }
          }
          if(!ws)throw Error('workspace create failed');
          const archived=new Set(ctx.workspaces.list.getSnapshot().archivedSessionIds||[]);
          const liveSessions=(ws.sessionIds||[]).filter(sid=>!archived.has(sid)&&ctx.sessions.list.getSnapshot().byId[sid]);
          let sid=!forceNewSession && liveSessions.length ? liveSessions[0] : null;
          if(!sid){
            sid=await ctx.sessions.create({workspaceId:ws.workspaceId});
          }
          ctx.uiWorkspace.openSession(sid);
          if(initialPrompt && typeof initialPrompt==='string' && initialPrompt.trim()){
            setTimeout(async()=>{
              try{
                await ctx.sessions.using(sid,{source:'controllerOperation'},async ref=>{
                  await ref.ready;
                  await ref.binding.session.prompt([{type:'text',text:initialPrompt.trim()}],'queue');
                });
              }catch(promptErr){
                console.warn('[cocollab] auto prompt fallback:',promptErr);
              }
            },180);
          }
          emit('opened',{ok:true,dir,workspaceId:ws.workspaceId,sessionId:sid});
        }catch(err){
          emit('opened',{ok:false,dir,error:err?.message||'切换工作区失败'});
        }
      };

      const openSession=e=>{
        const {id}=JSON.parse(e.detail||'{}');
        if(id && ctx.sessions.list.getSnapshot().byId[id]) ctx.uiWorkspace.openSession(id);
      };

      document.addEventListener('collab:openWorkspace',openWorkspace);
      document.addEventListener('collab:openSession',openSession);

      // ---- Unified Account + Native DSH Settings Integration ----
      const PRUNED_SLOTS = {
        'settings.section': new Set(['agent-presets', 'remote-connection', 'account']),
        'settings.general.group': new Set(['updates']),
        'settings.general.item': new Set(['appearance']),
        'settings.general.group.data.item': new Set(['deepseek-chat-import']),
      };
      if (ctx.slots && typeof ctx.slots.entriesOfSlot === 'function' && !ctx.slots.__cocollabPruned) {
        const origEntriesOfSlot = ctx.slots.entriesOfSlot.bind(ctx.slots);
        const origEntries = typeof ctx.slots.entries === 'function' ? ctx.slots.entries.bind(ctx.slots) : null;
        const filterSlotEntries = (key, entries) => {
          const hiddenIds = PRUNED_SLOTS[key];
          if (!hiddenIds || !Array.isArray(entries)) return entries;
          return entries.filter((entry) => !hiddenIds.has(entry?.options?.id));
        };
        ctx.slots.__cocollabPruned = true;
        ctx.slots.entriesOfSlot = (key) => filterSlotEntries(key, origEntriesOfSlot(key));
        if (origEntries) {
          ctx.slots.entries = (key) => filterSlotEntries(key, origEntries(key));
        }
        registrations.push(() => {
          ctx.slots.entriesOfSlot = origEntriesOfSlot;
          if (origEntries) ctx.slots.entries = origEntries;
          delete ctx.slots.__cocollabPruned;
        });
      }

      const acctListeners = new Set();
      let acctSnapshot = {
        displayName: '我的账号',
        username: '',
        balance: '--',
        logoutLabel: '切换账号',
        roleTitle: '',
        school: '',
        college: '',
        major: '',
        grade: '',
        uid: '',
        avatarColor: '#365d93',
        stats: { teamsCount: 0, uploaded: 0, updates: 0, hubPublished: 0 },
        imageModel: '',
        imageModels: [],
        appVersion: '',
        prefs: { collabVisibility: 'auto', teamUpdateReminders: true },
      };
      const subscribeAccount = (fn) => {
        acctListeners.add(fn);
        return () => acctListeners.delete(fn);
      };
      const getAccountSnapshot = () => acctSnapshot;
      const onAccountEvent = (ev) => {
        try {
          const parsed = JSON.parse(ev.detail || '{}');
          if (parsed && typeof parsed === 'object') {
            acctSnapshot = { ...acctSnapshot, ...parsed };
            for (const fn of acctListeners) {
              try { fn(); } catch {}
            }
          }
        } catch {}
      };
      const sendAccountAction = (action, extra = {}) => {
        document.dispatchEvent(new CustomEvent('collab:accountAction', { detail: JSON.stringify({ action, ...extra }) }));
      };
      document.addEventListener('collab:account', onAccountEvent);
      document.dispatchEvent(new CustomEvent('collab:requestAccount'));
      registrations.push(() => document.removeEventListener('collab:account', onAccountEvent));

      const dockListeners = new Set();
      let dockSnapshot = {
        pageOpen: false,
        workspaceId: '',
        workspaceName: '默认工作区',
        workspaceScope: 'personal',
        workspaceDir: '',
        teamId: '',
        teamName: '',
        counts: { rule: 0, skill: 0, material: 0, total: 0 },
        localCounts: { rule: 0, skill: 0, material: 0, total: 0 },
        collabVisibility: 'auto',
        teamUpdateReminders: true,
        showCollabTrigger: true,
        teams: [],
        pendingApprovalsCount: 0,
        school: '',
      };
      const subscribeDock = (fn) => {
        dockListeners.add(fn);
        return () => dockListeners.delete(fn);
      };
      const getDockSnapshot = () => dockSnapshot;
      const onDockEvent = (ev) => {
        try {
          const parsed = JSON.parse(ev.detail || '{}');
          if (parsed && typeof parsed === 'object') {
            dockSnapshot = { ...dockSnapshot, ...parsed };
            for (const fn of dockListeners) {
              try { fn(); } catch {}
            }
          }
        } catch {}
      };
      const sendDockAction = (action, extra = {}) => {
        document.dispatchEvent(new CustomEvent('collab:dockAction', { detail: JSON.stringify({ action, ...extra }) }));
      };
      document.addEventListener('collab:workspaceDock', onDockEvent);
      document.dispatchEvent(new CustomEvent('collab:requestDock'));
      registrations.push(() => document.removeEventListener('collab:workspaceDock', onDockEvent));

      function ccIconSvg(paths, size = 16) {
        return jsx('svg', {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.75,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { flexShrink: 0, display: 'block' },
          children: paths.map((d, idx) => jsx('path', { d }, idx)),
        });
      }

      function AvatarBadge({ name, color, size = 28 }) {
        const ch = (String(name || '我').trim()[0] || '我').toUpperCase();
        return jsx('span', {
          className: 'cc-uni-avatar',
          style: {
            width: size + 'px',
            height: size + 'px',
            fontSize: Math.max(11, Math.round(size * 0.44)) + 'px',
            backgroundColor: color || '#365d93',
          },
          children: ch,
        });
      }

      function formatShortBalance(bal) {
        const s = String(bal || '').trim();
        if (!s || s === '--') return '';
        const parts = s.split('·').map((x) => x.trim()).filter(Boolean);
        return parts.length > 1 ? parts[parts.length - 1] : s;
      }

      function UnifiedAccountSettingsFooter({ wide, settingsOpen, openSettings, settingsShortcut }) {
        const acct = React.useSyncExternalStore(subscribeAccount, getAccountSnapshot);
        const [menuOpen, setMenuOpen] = React.useState(false);
        const [refreshing, setRefreshing] = React.useState(false);
        const wrapRef = React.useRef(null);

        React.useEffect(() => {
          document.dispatchEvent(new CustomEvent('collab:requestAccount'));
        }, []);

        React.useEffect(() => {
          const onOpenSettings = (ev) => {
            try {
              const d = JSON.parse(ev.detail || '{}');
              openSettings(d?.sectionId || undefined);
            } catch {
              openSettings();
            }
          };
          document.addEventListener('collab:openSettings', onOpenSettings);
          return () => document.removeEventListener('collab:openSettings', onOpenSettings);
        }, [openSettings]);

        React.useEffect(() => {
          if (!menuOpen) return;
          const onDocClick = (ev) => {
            if (wrapRef.current && !wrapRef.current.contains(ev.target)) {
              setMenuOpen(false);
            }
          };
          const onKeyDown = (ev) => {
            if (ev.key === 'Escape') setMenuOpen(false);
          };
          document.addEventListener('mousedown', onDocClick, true);
          document.addEventListener('keydown', onKeyDown, true);
          return () => {
            document.removeEventListener('mousedown', onDocClick, true);
            document.removeEventListener('keydown', onKeyDown, true);
          };
        }, [menuOpen]);

        const shortBal = formatShortBalance(acct.balance);
        const isCollabHidden = acct.prefs?.collabVisibility === 'hide';
        const subLine = isCollabHidden
          ? (shortBal || '账号与余额')
          : ([acct.school || acct.roleTitle, shortBal].filter(Boolean).join(' · ') || '账号与余额');
        const rawKeys = Array.isArray(settingsShortcut?.keys) ? settingsShortcut.keys.filter(Boolean) : [];
        const shortcutHint = rawKeys.length
          ? (rawKeys.includes('+') ? rawKeys.join('') : rawKeys.join('+'))
          : 'Ctrl+,';

        const triggerRefresh = () => {
          if (refreshing) return;
          setRefreshing(true);
          sendAccountAction('refresh');
          setTimeout(() => setRefreshing(false), 900);
        };

        const popover = menuOpen
          ? jsxs('div', {
              className: 'cc-uni-pop',
              role: 'menu',
              'data-cc-account-popover': '',
              children: [
                jsxs('div', {
                  className: 'cc-uni-pop-head',
                  children: [
                    jsxs('div', {
                      className: 'cc-uni-pop-id',
                      children: [
                        jsx('span', { className: 'cc-uni-pop-name', children: acct.displayName || '我的账号' }),
                        acct.school
                          ? jsxs('button', {
                              type: 'button',
                              className: 'cc-uni-pop-school-btn',
                              'data-cc-pop-act': 'schoolHub',
                              title: `进入「${acct.school}」公共资源库`,
                              onClick: () => {
                                setMenuOpen(false);
                                sendDockAction('openHub', { school: acct.school });
                              },
                              children: [
                                ccIconSvg(['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'], 12),
                                jsx('span', { className: 'cc-uni-pop-school-txt', children: acct.school }),
                                jsx('span', { className: 'cc-uni-pop-school-chev', 'aria-hidden': 'true', children: '›' }),
                              ],
                            })
                          : jsxs('button', {
                              type: 'button',
                              className: 'cc-uni-pop-school-btn is-empty',
                              'data-cc-pop-act': 'fillSchool',
                              title: '填写所在高校以访问本校公共资源库',
                              onClick: () => {
                                setMenuOpen(false);
                                sendAccountAction('openProfile', { focusSchool: true });
                              },
                              children: [
                                jsx('span', { className: 'cc-uni-pop-school-txt', children: '填写学校' }),
                                jsx('span', { className: 'cc-uni-pop-school-chev', 'aria-hidden': 'true', children: '›' }),
                              ],
                            }),
                      ],
                    }),
                    jsxs('div', {
                      className: 'cc-uni-pop-bal-row',
                      children: [
                        jsx('strong', { className: 'cc-uni-pop-bal', children: acct.balance || '--' }),
                        jsx('button', {
                          type: 'button',
                          className: 'cc-uni-ico-btn' + (refreshing ? ' is-spin' : ''),
                          title: '刷新余额',
                          'aria-label': '刷新余额',
                          onClick: triggerRefresh,
                          children: ccIconSvg(['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'], 13),
                        }),
                      ],
                    }),
                  ],
                }),
                jsx('div', { className: 'cc-uni-pop-sep' }),
                jsxs('button', {
                  type: 'button',
                  role: 'menuitem',
                  className: 'cc-uni-pop-item',
                  'data-cc-pop-act': 'profile',
                  onClick: () => { setMenuOpen(false); sendAccountAction('openProfile'); },
                  children: [
                    ccIconSvg(['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'], 14),
                    jsx('span', { className: 'cc-uni-pop-lbl', children: '个人资料' }),
                  ],
                }),
                jsxs('button', {
                  type: 'button',
                  role: 'menuitem',
                  className: 'cc-uni-pop-item',
                  'data-cc-pop-act': 'topup',
                  onClick: () => { setMenuOpen(false); sendAccountAction('topup'); },
                  children: [
                    ccIconSvg(['M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z', 'M2 10h20'], 14),
                    jsx('span', { className: 'cc-uni-pop-lbl', children: '充值与兑换' }),
                  ],
                }),
                jsxs('button', {
                  type: 'button',
                  role: 'menuitem',
                  className: 'cc-uni-pop-item',
                  'data-cc-pop-act': 'settings',
                  onClick: () => { setMenuOpen(false); openSettings('cocollab-account'); },
                  children: [
                    ccIconSvg(['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'], 14),
                    jsx('span', { className: 'cc-uni-pop-lbl', children: '设置' }),
                    jsx('span', { className: 'cc-uni-pop-kbd', children: shortcutHint }),
                  ],
                }),
                jsx('div', { className: 'cc-uni-pop-sep' }),
                jsxs('button', {
                  type: 'button',
                  role: 'menuitem',
                  className: 'cc-uni-pop-item is-danger',
                  'data-cc-pop-act': 'logout',
                  onClick: () => { setMenuOpen(false); sendAccountAction('logout'); },
                  children: [
                    ccIconSvg(['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'], 14),
                    jsx('span', { className: 'cc-uni-pop-lbl', children: acct.logoutLabel || '切换账号' }),
                  ],
                }),
              ],
            })
          : null;

        if (!wide) {
          return jsxs('div', {
            ref: wrapRef,
            className: 'cc-uni-footer is-rail',
            'data-cc-unified-footer': 'rail',
            children: [
              popover,
              jsx('button', {
                type: 'button',
                className: 'cc-uni-rail-btn',
                title: `${acct.displayName || '我的账号'}${acct.school ? ' · ' + acct.school : ''} · 账号与设置`,
                'aria-label': '账号与设置',
                'aria-expanded': menuOpen,
                onClick: () => {
                  document.dispatchEvent(new CustomEvent('collab:requestAccount'));
                  setMenuOpen((v) => !v);
                },
                children: jsx(AvatarBadge, { name: acct.displayName, color: acct.avatarColor, size: 26 }),
              }),
            ],
          });
        }

        return jsxs('div', {
          ref: wrapRef,
          className: 'cc-uni-footer',
          'data-cc-unified-footer': 'wide',
          children: [
            popover,
            jsxs('button', {
              type: 'button',
              className: 'cc-uni-acct-trigger' + (menuOpen ? ' is-open' : ''),
              'data-cc-account-trigger': '',
              title: `${acct.displayName || '我的账号'}${acct.school ? ' · ' + acct.school : ''}${acct.balance ? ' · ' + acct.balance : ''}`,
              'aria-expanded': menuOpen,
              onClick: () => {
                document.dispatchEvent(new CustomEvent('collab:requestAccount'));
                setMenuOpen((v) => !v);
              },
              children: [
                jsx(AvatarBadge, { name: acct.displayName, color: acct.avatarColor, size: 28 }),
                jsxs('span', {
                  className: 'cc-uni-acct-meta',
                  children: [
                    jsx('span', { className: 'cc-uni-acct-name', children: acct.displayName || '我的账号' }),
                    jsx('span', { className: 'cc-uni-acct-sub', children: subLine }),
                  ],
                }),
              ],
            }),
            jsx('button', {
              type: 'button',
              className: 'cc-uni-gear-btn' + (settingsOpen ? ' is-active' : ''),
              'data-cc-settings-trigger': '',
              title: `设置 (${shortcutHint})`,
              'aria-label': '设置',
              'aria-haspopup': 'dialog',
              'aria-expanded': settingsOpen,
              onClick: () => {
                setMenuOpen(false);
                openSettings();
              },
              children: ccIconSvg(['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'], 15),
            }),
          ],
        });
      }

      function CocollabAccountSection({ close }) {
        const acct = React.useSyncExternalStore(subscribeAccount, getAccountSnapshot);
        const [refreshing, setRefreshing] = React.useState(false);

        React.useEffect(() => {
          document.dispatchEvent(new CustomEvent('collab:requestAccount'));
        }, []);

        const isCollabHidden = acct.prefs?.collabVisibility === 'hide';
        const eduLine = [acct.school, acct.college, acct.major, acct.grade].filter(Boolean).join(' · ') || '点击右侧编辑个人资料';
        const st = acct.stats || { teamsCount: 0, uploaded: 0, updates: 0, hubPublished: 0 };
        const hasCollabStats = !isCollabHidden && ((st.teamsCount || 0) + (st.uploaded || 0) + (st.updates || 0) + (st.hubPublished || 0) > 0);

        return jsxs('div', {
          className: 'cc-set-sec',
          'data-cc-settings-section': 'cocollab-account',
          children: [
            jsx('h2', { className: 'cc-set-title', children: '账号与余额' }),
            jsxs('div', {
              className: 'cc-set-card',
              children: [
                jsxs('div', {
                  className: 'cc-set-profile-row',
                  children: [
                    jsx(AvatarBadge, { name: acct.displayName, color: acct.avatarColor, size: 42 }),
                    jsxs('div', {
                      className: 'cc-set-profile-meta',
                      children: [
                        jsxs('div', {
                          className: 'cc-set-name-row',
                          children: [
                            jsx('strong', { children: acct.displayName || '我的账号' }),
                            acct.roleTitle ? jsx('span', { className: 'cc-set-role', children: acct.roleTitle }) : null,
                          ],
                        }),
                        jsx('div', { className: 'cc-set-sub', children: eduLine }),
                      ],
                    }),
                    jsx('button', {
                      type: 'button',
                      className: 'cc-set-btn',
                      onClick: () => { close?.(); sendAccountAction('openProfile'); },
                      children: '编辑资料',
                    }),
                  ],
                }),
                jsx('div', { className: 'cc-set-divider' }),
                jsxs('div', {
                  className: 'cc-set-row',
                  children: [
                    jsxs('div', {
                      className: 'cc-set-row-info',
                      children: [
                        jsx('span', { className: 'cc-set-row-lbl', children: '账户余额' }),
                        jsx('strong', { className: 'cc-set-bal', children: acct.balance || '--' }),
                      ],
                    }),
                    jsxs('div', {
                      className: 'cc-set-actions',
                      children: [
                        jsx('button', {
                          type: 'button',
                          className: 'cc-set-btn',
                          disabled: refreshing,
                          onClick: () => {
                            setRefreshing(true);
                            sendAccountAction('refresh');
                            setTimeout(() => setRefreshing(false), 900);
                          },
                          children: refreshing ? '刷新中…' : '刷新余额',
                        }),
                        jsx('button', {
                          type: 'button',
                          className: 'cc-set-btn is-primary',
                          onClick: () => { close?.(); sendAccountAction('topup'); },
                          children: '充值与兑换',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            hasCollabStats ? jsx('h3', { className: 'cc-set-group-title', children: '协作统计' }) : null,
            hasCollabStats
              ? jsxs('div', {
                  className: 'cc-set-stats',
                  children: [
                    jsxs('div', { className: 'cc-set-stat', children: [jsx('strong', { children: st.teamsCount ?? 0 }), jsx('span', { children: '加入团队' })] }),
                    jsxs('div', { className: 'cc-set-stat', children: [jsx('strong', { children: st.uploaded ?? 0 }), jsx('span', { children: '团队上传' })] }),
                    jsxs('div', { className: 'cc-set-stat', children: [jsx('strong', { children: st.updates ?? 0 }), jsx('span', { children: '参与更新' })] }),
                    jsxs('div', { className: 'cc-set-stat', children: [jsx('strong', { children: st.hubPublished ?? 0 }), jsx('span', { children: '公共区分享' })] }),
                  ],
                })
              : null,
            jsx('h3', { className: 'cc-set-group-title', children: '账号与版本' }),
            jsx('div', {
              className: 'cc-set-card',
              children: jsxs('div', {
                className: 'cc-set-row',
                children: [
                  jsxs('div', {
                    className: 'cc-set-row-info',
                    children: [
                      jsx('span', { className: 'cc-set-row-lbl', children: `Cocollab 桌面端${acct.appVersion ? ' · v' + acct.appVersion : ''}` }),
                      jsx('span', { className: 'cc-set-sub', children: '切换账号后将重新加载对应账号的工作区' }),
                    ],
                  }),
                  jsx('button', {
                    type: 'button',
                    className: 'cc-set-btn is-danger',
                    onClick: () => { close?.(); sendAccountAction('logout'); },
                    children: acct.logoutLabel || '切换账号',
                  }),
                ],
              }),
            }),
          ],
        });
      }

      function CocollabAiToolsSection() {
        const acct = React.useSyncExternalStore(subscribeAccount, getAccountSnapshot);
        const [cuaEnabled, setCuaEnabled] = React.useState(true);
        const [cuaBusy, setCuaBusy] = React.useState(false);

        React.useEffect(() => {
          document.dispatchEvent(new CustomEvent('collab:requestAccount'));
          let alive = true;
          fetch('/api/cocollab/cua', { credentials: 'same-origin' })
            .then((r) => r.json())
            .then((d) => { if (alive && typeof d?.enabled === 'boolean') setCuaEnabled(d.enabled); })
            .catch(() => {});
          return () => { alive = false; };
        }, []);

        const toggleCua = async () => {
          if (cuaBusy) return;
          setCuaBusy(true);
          try {
            const next = !cuaEnabled;
            const resp = await fetch('/api/cocollab/cua', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ enabled: next }),
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok && data.ok) setCuaEnabled(Boolean(data.enabled));
          } finally {
            setCuaBusy(false);
          }
        };

        const models = Array.isArray(acct.imageModels) ? acct.imageModels : [];

        return jsxs('div', {
          className: 'cc-set-sec',
          'data-cc-settings-section': 'cocollab-ai-tools',
          children: [
            jsx('h2', { className: 'cc-set-title', children: '生图与能力' }),
            jsxs('div', {
              className: 'cc-set-card',
              children: [
                jsxs('div', {
                  className: 'cc-set-row',
                  children: [
                    jsxs('div', {
                      className: 'cc-set-row-info',
                      children: [
                        jsx('span', { className: 'cc-set-row-lbl', children: '默认生图模型' }),
                        jsx('span', { className: 'cc-set-sub', children: '在对话中要求生成或修改图片时默认调用此模型' }),
                      ],
                    }),
                    models.length > 0
                      ? jsx('select', {
                          className: 'cc-set-select',
                          'aria-label': '默认生图模型',
                          value: acct.imageModel || models[0]?.[0] || '',
                          onChange: (ev) => sendAccountAction('setImageModel', { model: ev.target.value }),
                          children: models.map(([v, l]) => jsx('option', { value: v, children: l }, v)),
                        })
                      : jsx('span', { className: 'cc-set-sub', children: acct.imageModel || '默认模型' }),
                  ],
                }),
                jsx('div', { className: 'cc-set-divider' }),
                jsxs('div', {
                  className: 'cc-set-row',
                  children: [
                    jsxs('div', {
                      className: 'cc-set-row-info',
                      children: [
                        jsx('span', { className: 'cc-set-row-lbl', children: '电脑操控（Computer Use）' }),
                        jsx('span', { className: 'cc-set-sub', children: '允许支持的模型（DeepSeek Flash / Gemini 4 系列）操作本地桌面窗口' }),
                      ],
                    }),
                    jsx('button', {
                      type: 'button',
                      role: 'switch',
                      'aria-checked': cuaEnabled,
                      disabled: cuaBusy,
                      className: 'cc-set-switch' + (cuaEnabled ? ' is-on' : ''),
                      onClick: toggleCua,
                      children: jsx('span', { className: 'cc-set-switch-thumb' }),
                    }),
                  ],
                }),
                jsx('div', { className: 'cc-set-divider' }),
                jsxs('div', {
                  className: 'cc-set-row',
                  children: [
                    jsxs('div', {
                      className: 'cc-set-row-info',
                      children: [
                        jsx('span', { className: 'cc-set-row-lbl', children: 'Agent 图文输出规范' }),
                        jsx('span', { className: 'cc-set-sub', children: '统一先结论后展开、本地图表绝对路径内联预览、自动图注与暗色背景保护' }),
                      ],
                    }),
                    jsx('span', { className: 'cc-set-pill-ok', children: '已启用' }),
                  ],
                }),
              ],
            }),
          ],
        });
      }

      function CocollabCollabSection({ close }) {
        const acct = React.useSyncExternalStore(subscribeAccount, getAccountSnapshot);
        const dock = React.useSyncExternalStore(subscribeDock, getDockSnapshot);

        React.useEffect(() => {
          document.dispatchEvent(new CustomEvent('collab:requestAccount'));
          document.dispatchEvent(new CustomEvent('collab:requestDock'));
        }, []);

        const vis = acct.prefs?.collabVisibility || dock.collabVisibility || 'auto';
        const reminders = acct.prefs?.teamUpdateReminders !== false;
        const teamCount = Array.isArray(dock.teams) ? dock.teams.length : (acct.stats?.teamsCount || 0);

        return jsxs('div', {
          className: 'cc-set-sec',
          'data-cc-settings-section': 'cocollab-collab',
          children: [
            jsx('h2', { className: 'cc-set-title', children: '协作与团队' }),
            jsxs('div', {
              className: 'cc-set-card',
              children: [
                jsxs('div', {
                  className: 'cc-set-row',
                  children: [
                    jsxs('div', {
                      className: 'cc-set-row-info',
                      children: [
                        jsx('span', { className: 'cc-set-row-lbl', children: '团队与协作入口' }),
                        jsx('span', { className: 'cc-set-sub', children: '默认仅在加入团队后于左侧栏显示；选“隐藏”可进入纯净个人模式' }),
                      ],
                    }),
                    jsx('select', {
                      className: 'cc-set-select',
                      'aria-label': '团队与协作入口',
                      'data-cc-pref-visibility': '',
                      value: vis,
                      onChange: (ev) => sendDockAction('savePrefs', { collabVisibility: ev.target.value }),
                      children: [
                        jsx('option', { value: 'auto', children: '自动（有团队时显示）' }),
                        jsx('option', { value: 'show', children: '始终显示' }),
                        jsx('option', { value: 'hide', children: '隐藏（纯净个人模式）' }),
                      ],
                    }),
                  ],
                }),
                jsx('div', { className: 'cc-set-divider' }),
                jsxs('div', {
                  className: 'cc-set-row',
                  children: [
                    jsxs('div', {
                      className: 'cc-set-row-info',
                      children: [
                        jsx('span', { className: 'cc-set-row-lbl', children: '团队更新主动提醒' }),
                        jsx('span', { className: 'cc-set-sub', children: '关闭后将静默团队工作区顶部的更新条与 AI 同步提醒' }),
                      ],
                    }),
                    jsx('button', {
                      type: 'button',
                      role: 'switch',
                      'aria-checked': reminders,
                      'data-cc-pref-reminders': '',
                      className: 'cc-set-switch' + (reminders ? ' is-on' : ''),
                      onClick: () => sendDockAction('savePrefs', { teamUpdateReminders: !reminders }),
                      children: jsx('span', { className: 'cc-set-switch-thumb' }),
                    }),
                  ],
                }),
              ],
            }),
            jsx('h3', { className: 'cc-set-group-title', children: '按需入口' }),
            jsx('div', {
              className: 'cc-set-card',
              children: jsxs('div', {
                className: 'cc-set-row',
                children: [
                  jsxs('div', {
                    className: 'cc-set-row-info',
                    children: [
                      jsx('span', { className: 'cc-set-row-lbl', children: teamCount > 0 ? `已加入 ${teamCount} 个活跃团队` : '按需使用团队协作与公共资源库' }),
                      jsx('span', { className: 'cc-set-sub', children: '即使处于纯净个人模式，仍可随时从这里浏览公开 Skills 或加入团队' }),
                    ],
                  }),
                  jsxs('div', {
                    className: 'cc-set-actions',
                    children: [
                      jsx('button', {
                        type: 'button',
                        className: 'cc-set-btn',
                        'data-cc-set-open-hub': '',
                        onClick: () => { close?.(); sendDockAction('openHub'); },
                        children: '公共资源库',
                      }),
                      jsx('button', {
                        type: 'button',
                        className: 'cc-set-btn',
                        'data-cc-set-open-teams': '',
                        onClick: () => { close?.(); sendDockAction('openTeamsJoin', { tab: 'code' }); },
                        children: '加入 / 创建团队',
                      }),
                    ],
                  }),
                ],
              }),
            }),
          ],
        });
      }

      function TopWorkspaceDock() {
        const dock = React.useSyncExternalStore(subscribeDock, getDockSnapshot);
        const [openMenu, setOpenMenu] = React.useState(''); // '' | 'assets' | 'collab'
        const [rightPx, setRightPx] = React.useState(16);
        const wrapRef = React.useRef(null);

        React.useEffect(() => {
          document.dispatchEvent(new CustomEvent('collab:requestDock'));
        }, []);

        React.useEffect(() => {
          if (dock.pageOpen && openMenu) setOpenMenu('');
        }, [dock.pageOpen, openMenu]);

        React.useEffect(() => {
          const calcRight = () => {
            try {
              const mainEl = document.querySelector('main');
              const mainRight = mainEl ? mainEl.getBoundingClientRect().right : window.innerWidth;
              let reserve = 16;
              const corner = document.querySelector('[data-conversation-header-corner]');
              if (corner) {
                const cr = corner.getBoundingClientRect();
                if (cr.width > 0 && cr.height > 0 && cr.top < 64 && cr.right <= mainRight + 4) {
                  reserve = Math.max(reserve, Math.round(mainRight - cr.left) + 8);
                }
              }
              const utilBtns = document.querySelectorAll('header [class*="headerUtilities"], header [class*="headerCorner"]');
              for (const u of utilBtns) {
                const r = u.getBoundingClientRect();
                if (r.width > 4 && r.height > 4 && r.top < 64 && r.left > window.innerWidth * 0.45 && r.right <= mainRight + 4) {
                  reserve = Math.max(reserve, Math.round(mainRight - r.left) + 8);
                }
              }
              const fromViewportRight = Math.max(16, Math.round(window.innerWidth - mainRight) + reserve);
              setRightPx((prev) => (Math.abs(prev - fromViewportRight) > 1 ? fromViewportRight : prev));
            } catch {}
          };
          calcRight();
          const obs = new MutationObserver(calcRight);
          obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'data-phase'] });
          window.addEventListener('resize', calcRight);
          return () => {
            obs.disconnect();
            window.removeEventListener('resize', calcRight);
          };
        }, []);

        React.useEffect(() => {
          if (!openMenu) return;
          const onDocClick = (ev) => {
            if (wrapRef.current && !wrapRef.current.contains(ev.target)) setOpenMenu('');
          };
          const onKey = (ev) => {
            if (ev.key === 'Escape') setOpenMenu('');
          };
          document.addEventListener('mousedown', onDocClick, true);
          document.addEventListener('keydown', onKey, true);
          return () => {
            document.removeEventListener('mousedown', onDocClick, true);
            document.removeEventListener('keydown', onKey, true);
          };
        }, [openMenu]);

        if (dock.pageOpen) return null;

        const counts = dock.counts || { rule: 0, skill: 0, material: 0, total: 0 };
        const total = counts.total || 0;
        const teams = Array.isArray(dock.teams) ? dock.teams : [];
        const hasPending = dock.showCollabTrigger && (dock.pendingApprovalsCount || 0) > 0;

        return jsxs('div', {
          ref: wrapRef,
          className: 'cc-top-dock',
          'data-cc-top-dock': '',
          style: { right: rightPx + 'px' },
          children: [
            jsxs('button', {
              type: 'button',
              className: 'cc-dock-btn' + (openMenu === 'assets' ? ' is-open' : ''),
              'data-cc-dock-assets': '',
              title: `${dock.workspaceName || '当前工作区'} · 规范、Skills 与资料`,
              'aria-expanded': openMenu === 'assets',
              onClick: () => setOpenMenu((m) => (m === 'assets' ? '' : 'assets')),
              children: [
                ccIconSvg(['M12 2L2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'], 14),
                jsx('span', { children: '工作区资料' }),
                total > 0 ? jsx('span', { className: 'cc-dock-cnt', children: total }) : null,
              ],
            }),
            dock.showCollabTrigger
              ? jsxs('button', {
                  type: 'button',
                  className: 'cc-dock-ico-btn' + (openMenu === 'collab' ? ' is-open' : ''),
                  'data-cc-dock-collab': '',
                  title: '公共资源库与团队协作',
                  'aria-label': '公共资源库与团队协作',
                  'aria-expanded': openMenu === 'collab',
                  onClick: () => setOpenMenu((m) => (m === 'collab' ? '' : 'collab')),
                  children: [
                    ccIconSvg(['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'], 15),
                    hasPending ? jsx('span', { className: 'cc-dock-dot', 'aria-hidden': 'true' }) : null,
                  ],
                })
              : null,
            openMenu === 'assets'
              ? jsxs('div', {
                  className: 'cc-dock-pop',
                  role: 'menu',
                  'data-cc-dock-popover': 'assets',
                  children: [
                    jsxs('div', {
                      className: 'cc-dock-pop-head',
                      children: [
                        jsx('span', { className: 'cc-dock-pop-title', title: dock.workspaceDir || '', children: dock.workspaceScope === 'team' && dock.teamName ? `${dock.teamName} / ${dock.workspaceName}` : (dock.workspaceName || '默认工作区') }),
                        jsxs('div', {
                          className: 'cc-dock-pop-tools',
                          children: [
                            jsx('button', {
                              type: 'button',
                              className: 'cc-uni-ico-btn',
                              title: '重新扫描本地磁盘',
                              'aria-label': '刷新本地列表',
                              onClick: () => sendDockAction('refreshWsCounts'),
                              children: ccIconSvg(['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'], 12),
                            }),
                            jsx('button', {
                              type: 'button',
                              className: 'cc-uni-ico-btn',
                              title: '打开本地文件夹',
                              'aria-label': '打开本地文件夹',
                              onClick: () => { setOpenMenu(''); sendDockAction('openFolder'); },
                              children: ccIconSvg(['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'], 12),
                            }),
                          ],
                        }),
                      ],
                    }),
                    jsx('div', { className: 'cc-uni-pop-sep' }),
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'rule',
                      onClick: () => { setOpenMenu(''); sendDockAction('openWsAssets', { kind: 'rule' }); },
                      children: [
                        ccIconSvg(['M9 11l3 3L22 4', 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: '规范' }),
                        counts.rule > 0 ? jsx('span', { className: 'cc-dock-item-cnt', children: counts.rule }) : null,
                      ],
                    }),
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'skill',
                      onClick: () => { setOpenMenu(''); sendDockAction('openWsAssets', { kind: 'skill' }); },
                      children: [
                        ccIconSvg(['M12 2L2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: 'Skills' }),
                        counts.skill > 0 ? jsx('span', { className: 'cc-dock-item-cnt', children: counts.skill }) : null,
                      ],
                    }),
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'material',
                      onClick: () => { setOpenMenu(''); sendDockAction('openWsAssets', { kind: 'material' }); },
                      children: [
                        ccIconSvg(['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: '资料' }),
                        counts.material > 0 ? jsx('span', { className: 'cc-dock-item-cnt', children: counts.material }) : null,
                      ],
                    }),
                    jsx('div', { className: 'cc-uni-pop-sep' }),
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'createSkill',
                      onClick: () => { setOpenMenu(''); sendDockAction('createInChat', { kind: 'skill' }); },
                      children: [
                        ccIconSvg(['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: '对话创建 Skill' }),
                      ],
                    }),
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'createRule',
                      onClick: () => { setOpenMenu(''); sendDockAction('createInChat', { kind: 'rule' }); },
                      children: [
                        ccIconSvg(['M12 5v14', 'M5 12h14'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: '对话创建规范' }),
                      ],
                    }),
                  ],
                })
              : null,
            openMenu === 'collab'
              ? jsxs('div', {
                  className: 'cc-dock-pop',
                  role: 'menu',
                  'data-cc-dock-popover': 'collab',
                  children: [
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'openHub',
                      onClick: () => { setOpenMenu(''); sendDockAction('openHub'); },
                      children: [
                        ccIconSvg(['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: '公共资源库' }),
                      ],
                    }),
                    jsxs('button', {
                      type: 'button',
                      role: 'menuitem',
                      className: 'cc-uni-pop-item',
                      'data-cc-dock-act': 'openTeamsJoin',
                      onClick: () => { setOpenMenu(''); sendDockAction('openTeamsJoin', { tab: 'code' }); },
                      children: [
                        ccIconSvg(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M19 8v6', 'M16 11h6'], 14),
                        jsx('span', { className: 'cc-uni-pop-lbl', children: '加入或创建团队' }),
                      ],
                    }),
                    teams.length > 0 ? jsx('div', { className: 'cc-uni-pop-sep' }) : null,
                    teams.length > 0 ? jsx('div', { className: 'cc-dock-pop-sub', children: '我的团队' }) : null,
                    ...teams.slice(0, 8).map((t) =>
                      jsxs('button', {
                        type: 'button',
                        role: 'menuitem',
                        className: 'cc-uni-pop-item',
                        onClick: () => { setOpenMenu(''); sendDockAction('openTeamDetail', { teamId: t.id }); },
                        children: [
                          ccIconSvg(['M17.5 19H7a5 5 0 0 1-.5-9.98A7 7 0 0 1 20 11a4 4 0 0 1-2.5 8z'], 14),
                          jsx('span', { className: 'cc-uni-pop-lbl', children: t.name }),
                          t.pendingApprovals > 0 ? jsx('span', { className: 'cc-dock-badge', children: t.pendingApprovals }) : null,
                        ],
                      }, t.id)
                    ),
                  ],
                })
              : null,
          ],
        });
      }

      function formatImageModelParts(id, label) {
        const raw = String(label || id || '').trim();
        const idx = raw.indexOf(' · ');
        if (idx > 0) {
          return { name: raw.slice(0, idx).trim(), meta: raw.slice(idx + 3).trim() };
        }
        return { name: raw, meta: '' };
      }

      function ImageModelMenuOption({ openPane, locked }) {
        const acct = React.useSyncExternalStore(subscribeAccount, getAccountSnapshot);
        React.useEffect(() => {
          if (!acct.imageModels || acct.imageModels.length === 0) {
            document.dispatchEvent(new CustomEvent('collab:requestAccount'));
          }
        }, []);

        const models = Array.isArray(acct.imageModels) ? acct.imageModels : [];
        const currentId = acct.imageModel || models[0]?.[0] || '';
        const matched = models.find(([v]) => v === currentId);
        const displayLabel = matched ? matched[1] : (currentId || '默认');

        return jsxs('button', {
          type: 'button',
          role: 'menuitem',
          className: 'cc-img-menu-opt',
          'data-cc-img-model-opt': '',
          'data-model-menu-pane': 'cocollab-image-model',
          disabled: Boolean(locked),
          title: `默认生图模型：${displayLabel}`,
          onClick: () => openPane?.({ key: 'cocollab-image-model', title: '生图模型' }),
          children: [
            jsx('span', { className: 'cc-img-menu-lbl', children: '生图模型' }),
            jsx('span', { className: 'cc-img-menu-val', children: displayLabel }),
            ccIconSvg(['M9 6l6 6-6 6'], 12),
          ],
        });
      }

      function ImageModelMenuPane({ dismiss, locked }) {
        const acct = React.useSyncExternalStore(subscribeAccount, getAccountSnapshot);
        React.useEffect(() => {
          document.dispatchEvent(new CustomEvent('collab:requestAccount'));
        }, []);

        const models = Array.isArray(acct.imageModels) && acct.imageModels.length > 0
          ? acct.imageModels
          : (acct.imageModel ? [[acct.imageModel, acct.imageModel]] : []);
        const currentId = acct.imageModel || models[0]?.[0] || '';

        const choose = (modelId) => {
          if (locked || !modelId) return;
          acctSnapshot = { ...acctSnapshot, imageModel: modelId };
          for (const fn of acctListeners) {
            try { fn(); } catch {}
          }
          sendAccountAction('setImageModel', { model: modelId });
          dismiss?.();
        };

        return jsxs('div', {
          className: 'cc-img-menu-pane',
          role: 'group',
          'aria-label': '生图模型列表',
          'data-cc-img-model-pane': '',
          children: [
            models.length === 0
              ? jsx('div', { className: 'cc-img-menu-empty', children: '暂无可用生图模型' })
              : models.map(([v, l]) => {
                  const selected = v === currentId;
                  const parts = formatImageModelParts(v, l);
                  return jsxs('button', {
                    type: 'button',
                    role: 'menuitemradio',
                    'aria-checked': selected,
                    disabled: Boolean(locked),
                    className: 'cc-img-menu-item' + (selected ? ' is-selected' : ''),
                    'data-cc-img-model-choice': v,
                    title: l || v,
                    onClick: () => choose(v),
                    children: [
                      jsxs('span', {
                        className: 'cc-img-menu-item-main',
                        children: [
                          jsx('span', { className: 'cc-img-menu-item-name', children: parts.name }),
                          parts.meta ? jsx('span', { className: 'cc-img-menu-item-meta', children: parts.meta }) : null,
                        ],
                      }),
                      selected
                        ? ccIconSvg(['M20 6L9 17l-5-5'], 14)
                        : jsx('span', { className: 'cc-img-menu-check-pad', 'aria-hidden': 'true' }),
                    ],
                  }, v);
                }),
          ],
        });
      }

      registrations.push(
        ctx.slots.inject('conversation.input.model.options', () =>
          ctx.slots.register({ name: 'conversation.input.model.options', id: 'cocollab-image-model', order: -10 }, ImageModelMenuOption)
        ),
        ctx.slots.inject('conversation.input.model.pane', () =>
          ctx.slots.register({ name: 'conversation.input.model.pane', key: 'cocollab-image-model' }, ImageModelMenuPane)
        ),
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'cocollab-top-dock', order: 10 }, TopWorkspaceDock)
        ),
        ctx.slots.inject('settings.launcher', () =>
          ctx.slots.register({ name: 'settings.launcher', priority: -10 }, UnifiedAccountSettingsFooter)
        ),
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register({ name: 'settings.section', id: 'cocollab-account', order: -20, label: '账号与余额' }, CocollabAccountSection)
        ),
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: 'cocollab-account' }, ({ size = 16 }) =>
            ccIconSvg(['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'], size)
          )
        ),
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register({ name: 'settings.section', id: 'cocollab-ai-tools', order: 5, label: '生图与能力' }, CocollabAiToolsSection)
        ),
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: 'cocollab-ai-tools' }, ({ size = 16 }) =>
            ccIconSvg(['M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z', 'M5 19l1-2.5L8.5 15.5 6 14.5 5 12l-1 2.5L1.5 15.5 4 16.5 5 19z'], size)
          )
        ),
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register({ name: 'settings.section', id: 'cocollab-collab', order: 8, label: '协作与团队' }, CocollabCollabSection)
        ),
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: 'cocollab-collab' }, ({ size = 16 }) =>
            ccIconSvg(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'], size)
          )
        )
      );

      registrations.push(
        ()=>document.removeEventListener('collab:openWorkspace',openWorkspace),
        ()=>document.removeEventListener('collab:openSession',openSession),
        ctx.sessions.list.subscribe(publish),
        ctx.workspaces.list.subscribe(publish),
        current.subscribe(publish)
      );
      publish();
      return ()=>{
        registrations.reverse().forEach(dispose=>dispose?.());
      };
    }
    const inject = ['slots', 'theme','sidebarRightTabs','sidebarRight','uiSession','layout','uiWorkspace','sessions','workspaces','modelDirectories'];
    function apply(ctx) {
      let disposeTheme = () => {};
      let disposeOverride = () => {};
      try {
        disposeTheme = ctx.theme.register({
          id: 'cocollab-dark',
          colorScheme: 'dark',
          tokens: TOKENS_LIGHT,
        });
      } catch {
        // already registered during HMR
      }
      try {
        disposeOverride = ctx.theme.overrideTokens('brand-cocollab-ui', OVERRIDE_MODES);
        ctx.theme.setTheme('cocollab-dark');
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
      const d4 = ctx.slots.inject('conversation.input.right', () =>
        ctx.slots.register({ name: 'conversation.input.right', id: 'cocollab.cua', order: 5 }, CuaControlPill)
      );
      const desktop = window.cocollabDesktop && installDesktop(ctx);
      const dSanitize = installBrandSanitizer();

      ctx.effect(() => () => {
        desktop?.();
        dSanitize?.();
        d1?.(); d2?.(); d3?.(); d4?.();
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
            color-scheme: dark !important;
            --cc-ease-gemini: cubic-bezier(0.2, 0.8, 0.2, 1);
            --cc-ease-spring: cubic-bezier(0.2, 0.8, 0.2, 1);
            --ds-ease-in-out: cubic-bezier(0.2, 0.8, 0.2, 1) !important;
            --ds-transition-duration: 0.2s !important;
            --ds-transition-duration-fast: 0.14s !important;
            --ds-transition-duration-slow: 0.32s !important;
            --dsw-radius-md: 12px !important;
            --dsw-radius-lg: 16px !important;
          }

          body, body[data-ds-dark-theme] {
            background-color: #121213 !important;
            color: #ECECEC !important;
          }

          /* ---- CUA Capability Indicator & User Toggle Pill (AI Studio Dark chip style) ---- */
          .cc-cua-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            height: 26px;
            padding: 0 10px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 500;
            line-height: 1;
            cursor: pointer;
            border: 1px solid rgba(255, 255, 255, 0.11);
            background: #242426;
            color: #9E9E9E;
            white-space: nowrap;
            margin-right: 4px;
          }
          .cc-cua-pill.is-on {
            background: #253047;
            border-color: rgba(138, 180, 248, 0.28);
            color: #B9D4FF;
          }
          .cc-cua-pill.is-on:hover {
            background: #2D3A56;
          }
          .cc-cua-pill.is-off:hover {
            background: #2B2B2E;
            border-color: rgba(255, 255, 255, 0.18);
            color: #ECECEC;
          }
          .cc-cua-pill.is-unsupported {
            background: #1C1C1E;
            border-color: rgba(255, 255, 255, 0.07);
            color: #6E6E73;
          }
          .cc-cua-pill.is-unsupported:hover {
            background: #242426;
          }
          .cc-cua-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            flex-shrink: 0;
          }
          .cc-cua-pill.is-on .cc-cua-dot {
            box-shadow: 0 0 0 3px rgba(138, 180, 248, 0.20);
          }
          .cc-cua-tip {
            position: absolute;
            bottom: calc(100% + 7px);
            right: 0;
            padding: 5px 9px;
            border-radius: 8px;
            background: #2B2B2E;
            color: #ECECEC;
            border: 1px solid rgba(255, 255, 255, 0.12);
            font-size: 11px;
            white-space: nowrap;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
            pointer-events: none;
            z-index: 60;
            animation: ccGeminiPopoverIn 160ms var(--cc-ease-gemini) both;
          }

          [data-composer-card] button:has([data-model-id]) [class*="triggerLabel"]{font-weight:500;color:#ECECEC;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
          [data-composer-card] button:has([data-model-id]){background:#28282B;border:1px solid rgba(255,255,255,.08);border-radius:999px}
          :has(> [data-course-library]){height:100% !important;min-height:0 !important;grid-template-rows:auto 1fr !important}
          [data-course-library]{grid-area:2 / 2 / -1 / 2 !important;min-height:0 !important;height:100% !important;display:flex !important;flex-direction:column !important;overflow:hidden !important}
          [data-course-library] ~ [class*="_regionArea"],[data-course-library] ~ [class*="_panelList"]{display:none!important}
          [data-course-library][data-advanced] ~ [class*="_regionArea"],[data-course-library][data-advanced] ~ [class*="_panelList"]{display:flex!important}
          /* ---- Model Picker: left-aligned model name, right-aligned price ---- */
          [data-model-menu] [role="menuitemradio"] {
            gap: 8px;
          }
          .cc-model-row {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 8px !important;
            flex: 1 1 auto !important;
            min-width: 0 !important;
            width: 100% !important;
          }
          .cc-health-dot {
            width: 6.5px;
            height: 6.5px;
            border-radius: 50%;
            flex: 0 0 auto;
            display: inline-block;
            background: #cbd5e1;
          }
          .cc-health-dot.is-ok {
            background: #22c55e;
            box-shadow: 0 0 0 2.5px rgba(34, 197, 94, 0.16);
          }
          .cc-health-dot.is-warn {
            background: #f59e0b;
            box-shadow: 0 0 0 2.5px rgba(245, 158, 11, 0.16);
          }
          .cc-health-dot.is-down {
            background: #ef4444;
            box-shadow: 0 0 0 2.5px rgba(239, 68, 68, 0.16);
          }
          .cc-health-dot.is-unknown {
            background: #cbd5e1;
          }
          .cc-health-dot.is-team {
            background: #8AB4F8;
            box-shadow: 0 0 0 2.5px rgba(138, 180, 248, 0.20);
          }
          .cc-model-price.is-team {
            color: #8AB4F8;
            font-weight: 500;
          }
          .cc-team-trigger {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
            max-width: 100%;
          }
          .cc-team-trigger-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            min-width: 0;
          }
          .cc-team-tag {
            flex: none;
            font-size: 11px;
            font-weight: 500;
            line-height: 14px;
            padding: 1px 6px;
            border-radius: 6px;
            background: #253047;
            color: #B9D4FF;
            border: 1px solid rgba(138, 180, 248, 0.24);
          }
          .cc-team-dock {
            display: flex;
            align-items: center;
            gap: 8px;
            box-sizing: border-box;
            width: 100%;
            max-width: var(--dsh-composer-card-max-width, 768px);
            padding: 7px 11px;
            margin: 0 auto 6px;
            border-radius: 10px;
            font-size: 12px;
            line-height: 1.5;
          }
          .cc-team-dock.is-info {
            background: #1C2333;
            border: 1px solid rgba(138, 180, 248, 0.22);
            color: #D2E3FC;
          }
          .cc-team-dock.is-warn {
            background: rgba(242, 193, 107, 0.12);
            border: 1px solid rgba(242, 193, 107, 0.26);
            color: #F2C16B;
          }
          .cc-team-dock-tag {
            flex: none;
            font-size: 11px;
            font-weight: 600;
            padding: 1px 7px;
            border-radius: 6px;
            white-space: nowrap;
          }
          .cc-team-dock-tag.is-info {
            background: #383E50;
            color: #B9D4FF;
          }
          .cc-team-dock-tag.is-warn {
            background: rgba(242, 193, 107, 0.22);
            color: #F2C16B;
          }
          .cc-team-dock-text {
            flex: 1;
            min-width: 0;
          }
          .cc-team-dock-btn {
            flex: none;
            font-size: 11px;
            font-weight: 500;
            padding: 3px 9px;
            border-radius: 6px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: #242426;
            color: #ECECEC;
            cursor: pointer;
          }
          .cc-team-dock-btn:hover {
            background: #2B2B2E;
          }
          .cc-model-name {
            flex: 1 1 auto;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            text-align: left;
          }
          .cc-model-price {
            flex: 0 0 auto;
            margin-left: auto;
            font-size: 11px;
            font-variant-numeric: tabular-nums;
            color: #9E9E9E;
            white-space: nowrap;
            text-align: right;
          }
          .cc-model-price.is-free {
            color: #6DD5A0;
            font-weight: 500;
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
                0 6px 24px rgba(28, 25, 23, 0.06),
                0 0 0 2px rgba(28, 25, 23, 0.09);
            }
            50% {
              box-shadow:
                0 8px 28px rgba(28, 25, 23, 0.09),
                0 0 0 3px rgba(28, 25, 23, 0.12);
            }
          }

          @keyframes ccGeminiShimmerWave {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
          }

          @keyframes ccThinkingOrbit {
            0%   { transform: rotate(0deg) scale(1); }
            50%  { transform: rotate(195deg) scale(1.06); }
            100% { transform: rotate(360deg) scale(1); }
          }

          @keyframes ccThinkingPulse {
            0%, 100% {
              transform: translate(-50%, -50%) scale(0.75);
              opacity: 0.7;
            }
            50% {
              transform: translate(-50%, -50%) scale(1.18);
              opacity: 1;
            }
          }

          /* ---- Custom Cocollab Thinking Loop Indicator (Replaces DeepSeek Whale) ---- */
          [data-chat-running] svg,
          [data-chat-running] [class*="runningWhale"] {
            display: none !important;
          }
          [data-chat-running] [class*="runningIcon"] {
            width: 16px !important;
            height: 16px !important;
            contain: layout style !important;
            overflow: visible !important;
            position: relative !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
          }
          [data-chat-running] [class*="runningIcon"]::before {
            content: "";
            position: absolute;
            inset: 1px;
            border-radius: 50%;
            border: 1.75px solid rgba(255, 255, 255, 0.14);
            border-top-color: #8AB4F8;
            border-right-color: #B9D4FF;
            animation: ccThinkingOrbit 1.05s cubic-bezier(0.55, 0.18, 0.45, 0.82) infinite;
            box-sizing: border-box;
          }
          [data-chat-running] [class*="runningIcon"]::after {
            content: "";
            position: absolute;
            left: 50%;
            top: 50%;
            width: 4px;
            height: 4px;
            border-radius: 50%;
            background: #8AB4F8;
            animation: ccThinkingPulse 1.35s ease-in-out infinite;
          }
          [data-chat-running] [class*="runningText"] {
            font-weight: 500;
            letter-spacing: 0.01em;
            color: #9E9E9E !important;
          }

          /* ---- Gemini-Calm Hero Mark & Headline ---- */
          .cc-hero-mark-wrap {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          .cc-hero-mark-wrap::before {
            display: none;
          }
          .cc-hero-mark {
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.42);
            transition: transform 200ms var(--cc-ease-gemini);
          }
          .cc-hero-mark:hover {
            transform: scale(1.04);
          }

          .cc-hero-headline {color:#ECECEC;letter-spacing:-.025em;font-weight:500}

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

          /* ---- Gemini × AI Studio Dark Floating Composer ---- */
          [data-composer-card] {
            background: #1F2022 !important;
            border: 1px solid rgba(255, 255, 255, 0.09) !important;
            border-radius: 22px !important;
            box-shadow:
              0 12px 36px rgba(0, 0, 0, 0.36),
              0 1px 0 rgba(255, 255, 255, 0.04) inset !important;
            transition:
              border-color 180ms var(--cc-ease-gemini),
              box-shadow 200ms var(--cc-ease-gemini) !important;
          }
          [data-composer-card]:hover {
            border-color: rgba(255, 255, 255, 0.15) !important;
          }
          [data-composer-card]:focus-within {
            border-color: rgba(138, 180, 248, 0.38) !important;
            box-shadow:
              0 12px 38px rgba(0, 0, 0, 0.42),
              0 0 0 3px rgba(138, 180, 248, 0.10) !important;
          }

          /* ---- Standardized Editorial Rich Text & Image Output (Pure Graphite Dark) ---- */
          [data-message-id] [class*="G5Nw3G_markdown"] {
            color: #ECECEC;
            line-height: 1.65;
          }
          [data-message-id] [class*="G5Nw3G_markdown"] h1,
          [data-message-id] [class*="G5Nw3G_markdown"] h2,
          [data-message-id] [class*="G5Nw3G_markdown"] h3,
          [data-message-id] [class*="G5Nw3G_markdown"] h4 {
            color: #ECECEC;
            font-weight: 600;
            letter-spacing: -0.015em;
            margin-top: 1.25em;
            margin-bottom: 0.5em;
            line-height: 1.35;
          }
          [data-message-id] [class*="G5Nw3G_markdown"] h1 { font-size: 16px; }
          [data-message-id] [class*="G5Nw3G_markdown"] h2 { font-size: 14px; padding-bottom: 4px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
          [data-message-id] [class*="G5Nw3G_markdown"] h3 { font-size: 13px; }
          [data-message-id] [class*="G5Nw3G_markdown"] blockquote {
            margin: 12px 0;
            padding: 8px 14px;
            background: #1C1C1E;
            border-left: 2px solid #8AB4F8;
            border-radius: 0 8px 8px 0;
            color: #D0D0D4;
          }
          [data-message-id] [class*="G5Nw3G_markdown"] table {
            width: 100%;
            border-collapse: collapse;
            margin: 12px 0;
            font-size: 13px;
            font-variant-numeric: tabular-nums;
            background: #1C1C1E;
            border: 1px solid rgba(255, 255, 255, 0.09);
            border-radius: 10px;
            overflow: hidden;
          }
          [data-message-id] [class*="G5Nw3G_markdown"] th {
            background: #242426;
            color: #ECECEC;
            font-weight: 600;
            text-align: left;
            padding: 8px 12px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.10);
          }
          [data-message-id] [class*="G5Nw3G_markdown"] td {
            padding: 7px 12px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            color: #D8D8DC;
          }
          [data-message-id] [class*="G5Nw3G_markdown"] tr:last-child td {
            border-bottom: none;
          }
          [data-message-id] [class*="G5Nw3G_imageButton"] {
            display: block !important;
            width: fit-content;
            max-width: 100%;
            margin: 10px 0 4px !important;
            padding: 4px !important;
            border-radius: 12px !important;
            background: #1C1C1E !important;
            border: 1px solid rgba(255, 255, 255, 0.10) !important;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
            overflow: hidden;
            transition: border-color 160ms var(--cc-ease-gemini), box-shadow 160ms var(--cc-ease-gemini) !important;
          }
          [data-message-id] [class*="G5Nw3G_imageButton"]:hover {
            border-color: rgba(138, 180, 248, 0.42) !important;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
          }
          [data-message-id] [class*="G5Nw3G_imageButton"] [class*="G5Nw3G_image"] {
            border-radius: 8px !important;
            max-width: min(100%, 620px) !important;
            max-height: 420px !important;
            background: #181818;
          }
          [data-message-id] p.cc-fig-row {
            display: flex;
            flex-wrap: wrap;
            align-items: flex-start;
            gap: 10px;
            margin: 10px 0;
          }
          [data-message-id] p.cc-fig-row [class*="G5Nw3G_imageButton"] {
            margin: 0 !important;
          }
          [data-message-id] p.cc-fig-row [class*="G5Nw3G_imageButton"] [class*="G5Nw3G_image"] {
            max-width: 300px !important;
            max-height: 260px !important;
          }
          [data-message-id] .cc-fig-cap {
            display: block;
            margin: 4px 0 12px 2px;
            font-size: 12px;
            line-height: 1.45;
            color: #9E9E9E;
          }
          [data-message-id] [class*="G5Nw3G_imageAlt"] {
            display: inline-flex;
            align-items: center;
            padding: 4px 10px;
            margin: 4px 0;
            border-radius: 8px;
            background: #1C1C1E;
            border: 1px dashed rgba(255, 255, 255, 0.14);
            color: #9E9E9E !important;
            font-style: normal !important;
            font-size: 12px;
          }

          /* ---- Unified Bottom-Left Account + Settings Footer & Native Settings Sections ---- */
          [class*="_footerActions"]:has(> [data-cocollab-seat="sidebar"][data-wide="yes"]) {
            display: none !important;
          }
          .cc-uni-footer {
            position: relative;
            display: flex;
            align-items: center;
            gap: 4px;
            width: 100%;
            min-width: 0;
          }
          .cc-uni-footer.is-rail {
            justify-content: center;
          }
          .cc-uni-acct-trigger {
            flex: 1 1 auto;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 6px 8px;
            border: 1px solid transparent;
            border-radius: 10px;
            background: transparent;
            color: #ECECEC;
            text-align: left;
            cursor: pointer;
          }
          .cc-uni-acct-trigger:hover,
          .cc-uni-acct-trigger.is-open {
            background: #242426;
            border-color: rgba(255, 255, 255, 0.08);
          }
          .cc-uni-avatar {
            flex: none;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 50%;
            color: #FFFFFF;
            font-weight: 600;
            line-height: 1;
            user-select: none;
          }
          .cc-uni-acct-meta {
            display: flex;
            flex-direction: column;
            min-width: 0;
            flex: 1;
          }
          .cc-uni-acct-name {
            font-size: 13px;
            font-weight: 500;
            line-height: 1.3;
            color: #ECECEC;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .cc-uni-acct-sub {
            font-size: 11px;
            font-weight: 400;
            line-height: 1.35;
            color: #9E9E9E;
            font-variant-numeric: tabular-nums;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .cc-uni-gear-btn,
          .cc-uni-rail-btn {
            flex: none;
            width: 30px;
            height: 30px;
            padding: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: 1px solid transparent;
            border-radius: 8px;
            background: transparent;
            color: #9E9E9E;
            cursor: pointer;
          }
          .cc-uni-gear-btn:hover,
          .cc-uni-gear-btn.is-active,
          .cc-uni-rail-btn:hover {
            background: #242426;
            border-color: rgba(255, 255, 255, 0.08);
            color: #ECECEC;
          }
          .cc-uni-pop {
            position: absolute;
            left: 0;
            bottom: calc(100% + 8px);
            width: 244px;
            padding: 6px;
            border-radius: 12px;
            background: #1C1C1E;
            border: 1px solid rgba(255, 255, 255, 0.12);
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.54);
            z-index: 90;
            animation: ccGeminiPopoverIn 160ms var(--cc-ease-gemini) both;
          }
          .cc-uni-pop-head {
            padding: 8px 10px 6px;
          }
          .cc-uni-pop-id {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 4px;
          }
          .cc-uni-pop-name {
            font-size: 12px;
            font-weight: 500;
            color: #9E9E9E;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .cc-uni-pop-school {
            font-size: 11px;
            color: #6E6E73;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 110px;
          }
          .cc-uni-pop-school-btn {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            max-width: 142px;
            padding: 2px 7px;
            border-radius: 6px;
            border: 1px solid transparent;
            background: transparent;
            color: #9E9E9E;
            font-size: 11px;
            font-weight: 500;
            line-height: 16px;
            cursor: pointer;
            flex-shrink: 0;
            transition: background-color 140ms var(--cc-ease-gemini), border-color 140ms var(--cc-ease-gemini), color 140ms var(--cc-ease-gemini);
          }
          .cc-uni-pop-school-btn:hover {
            background: #2B2B2E;
            border-color: rgba(255, 255, 255, 0.10);
            color: #ECECEC;
          }
          .cc-uni-pop-school-btn.is-empty {
            color: #8AB4F8;
          }
          .cc-uni-pop-school-btn.is-empty:hover {
            background: rgba(138, 180, 248, 0.12);
            border-color: rgba(138, 180, 248, 0.28);
            color: #B9D4FF;
          }
          .cc-uni-pop-school-txt {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            min-width: 0;
          }
          .cc-uni-pop-school-chev {
            font-size: 12px;
            line-height: 1;
            opacity: 0.72;
            flex-shrink: 0;
          }
          .cc-uni-pop-bal-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          }
          .cc-uni-pop-bal {
            font-size: 16px;
            font-weight: 600;
            color: #ECECEC;
            font-variant-numeric: tabular-nums;
          }
          .cc-uni-ico-btn {
            width: 26px;
            height: 26px;
            padding: 0;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 6px;
            background: #242426;
            color: #9E9E9E;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          }
          .cc-uni-ico-btn:hover {
            background: #2B2B2E;
            color: #ECECEC;
          }
          .cc-uni-ico-btn.is-spin svg {
            animation: ccThinkingOrbit 0.8s linear infinite;
          }
          .cc-uni-pop-sep {
            height: 1px;
            margin: 4px 6px;
            background: rgba(255, 255, 255, 0.08);
          }
          .cc-uni-pop-item {
            width: 100%;
            display: flex;
            align-items: center;
            gap: 9px;
            padding: 8px 10px;
            border: none;
            border-radius: 8px;
            background: transparent;
            color: #ECECEC;
            font-size: 13px;
            font-weight: 400;
            text-align: left;
            cursor: pointer;
          }
          .cc-uni-pop-item:hover {
            background: #2B2B2E;
          }
          .cc-uni-pop-item.is-danger {
            color: #F28B82;
          }
          .cc-uni-pop-item.is-danger:hover {
            background: rgba(242, 139, 130, 0.12);
          }
          .cc-uni-pop-lbl {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .cc-uni-pop-kbd {
            font-size: 11px;
            color: #6E6E73;
            font-variant-numeric: tabular-nums;
          }

          /* ---- Native DSH Settings Modal: Cocollab Account & AI Tools Sections ---- */
          .cc-set-sec {
            display: flex;
            flex-direction: column;
            gap: 14px;
            color: #ECECEC;
          }
          .cc-set-title {
            margin: 0 0 2px;
            font-size: 16px;
            font-weight: 600;
            line-height: 1.35;
            color: #ECECEC;
          }
          .cc-set-group-title {
            margin: 6px 0 -4px;
            font-size: 12px;
            font-weight: 500;
            color: #9E9E9E;
          }
          .cc-set-card {
            background: #1C1C1E;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 12px;
            padding: 14px 16px;
          }
          .cc-set-profile-row {
            display: flex;
            align-items: center;
            gap: 12px;
          }
          .cc-set-profile-meta {
            flex: 1;
            min-width: 0;
          }
          .cc-set-name-row {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .cc-set-name-row strong {
            font-size: 14px;
            font-weight: 600;
            color: #ECECEC;
          }
          .cc-set-role {
            font-size: 11px;
            font-weight: 500;
            color: #9E9E9E;
            padding: 1px 6px;
            border-radius: 6px;
            background: #242426;
          }
          .cc-set-sub {
            display: block;
            margin-top: 2px;
            font-size: 12px;
            line-height: 1.45;
            color: #9E9E9E;
          }
          .cc-set-divider {
            height: 1px;
            margin: 12px 0;
            background: rgba(255, 255, 255, 0.08);
          }
          .cc-set-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
          }
          .cc-set-row-info {
            flex: 1;
            min-width: 0;
          }
          .cc-set-row-lbl {
            display: block;
            font-size: 13px;
            font-weight: 500;
            color: #ECECEC;
          }
          .cc-set-bal {
            display: block;
            margin-top: 2px;
            font-size: 16px;
            font-weight: 600;
            color: #ECECEC;
            font-variant-numeric: tabular-nums;
          }
          .cc-set-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
          }
          .cc-set-btn {
            height: 32px;
            padding: 0 12px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.13);
            background: #242426;
            color: #ECECEC;
            font-size: 13px;
            font-weight: 500;
            cursor: pointer;
            white-space: nowrap;
          }
          .cc-set-btn:hover:not(:disabled) {
            background: #2B2B2E;
            border-color: rgba(255, 255, 255, 0.22);
          }
          .cc-set-btn.is-primary {
            background: #EAEAEA;
            border-color: #EAEAEA;
            color: #121213;
          }
          .cc-set-btn.is-primary:hover:not(:disabled) {
            background: #FFFFFF;
            border-color: #FFFFFF;
          }
          .cc-set-btn.is-danger {
            color: #F28B82;
            border-color: rgba(242, 139, 130, 0.28);
            background: rgba(242, 139, 130, 0.08);
          }
          .cc-set-btn.is-danger:hover:not(:disabled) {
            background: rgba(242, 139, 130, 0.16);
          }
          .cc-set-stats {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 8px;
          }
          .cc-set-stat {
            background: #1C1C1E;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 10px;
            padding: 10px 12px;
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .cc-set-stat strong {
            font-size: 16px;
            font-weight: 600;
            color: #ECECEC;
            font-variant-numeric: tabular-nums;
          }
          .cc-set-stat span {
            font-size: 12px;
            color: #9E9E9E;
          }
          .cc-set-select {
            height: 32px;
            min-width: 190px;
            max-width: 240px;
            padding: 0 10px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.13);
            background: #242426;
            color: #ECECEC;
            font-size: 13px;
            cursor: pointer;
          }
          .cc-set-select:focus {
            outline: none;
            border-color: #8AB4F8;
          }
          .cc-set-switch {
            position: relative;
            flex: none;
            width: 38px;
            height: 22px;
            padding: 0;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: #3A3A3E;
            cursor: pointer;
          }
          .cc-set-switch.is-on {
            background: #8AB4F8;
            border-color: #8AB4F8;
          }
          .cc-set-switch-thumb {
            position: absolute;
            top: 2px;
            left: 2px;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: #ECECEC;
            transition: transform 160ms var(--cc-ease-gemini);
          }
          .cc-set-switch.is-on .cc-set-switch-thumb {
            transform: translateX(16px);
            background: #121213;
          }
          .cc-set-pill-ok {
            font-size: 12px;
            font-weight: 500;
            color: #6DD5A0;
            background: rgba(109, 213, 160, 0.12);
            padding: 2px 8px;
            border-radius: 6px;
            white-space: nowrap;
          }

          /* ---- Native Composer Model Menu: Image Model Option & Submenu Pane ---- */
          .cc-img-menu-opt {
            box-sizing: border-box;
            width: 100%;
            height: 34px;
            padding: 0 8px;
            border: 0;
            border-radius: var(--dsw-radius-md, 8px);
            background: transparent;
            color: var(--dsw-alias-label-primary, #ECECEC);
            font-family: inherit;
            font-size: 13px;
            font-weight: 400;
            line-height: 20px;
            text-align: start;
            display: flex;
            align-items: center;
            gap: 8px;
            cursor: pointer;
          }
          .cc-img-menu-opt:hover:not(:disabled),
          .cc-img-menu-opt:focus-visible {
            background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06));
            outline: none;
          }
          .cc-img-menu-opt:disabled {
            opacity: 0.45;
            cursor: default;
          }
          .cc-img-menu-lbl {
            flex: 0 0 auto;
            white-space: nowrap;
            color: var(--dsw-alias-label-primary, #ECECEC);
          }
          .cc-img-menu-val {
            flex: 1;
            min-width: 0;
            text-align: right;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            color: var(--dsw-alias-label-tertiary, #9E9E9E);
            font-size: 12px;
            font-variant-numeric: tabular-nums;
          }
          .cc-img-menu-opt svg {
            color: var(--dsw-alias-label-tertiary, #6E6E73);
            flex: none;
          }
          .cc-img-menu-pane {
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
            padding: 2px 0;
          }
          .cc-img-menu-empty {
            padding: 8px 10px;
            font-size: 12px;
            color: var(--dsw-alias-label-tertiary, #6E6E73);
          }
          .cc-img-menu-item {
            box-sizing: border-box;
            width: 100%;
            min-height: 34px;
            padding: 6px 8px;
            border: 0;
            border-radius: var(--dsw-radius-md, 8px);
            background: transparent;
            color: var(--dsw-alias-label-primary, #ECECEC);
            font-family: inherit;
            font-size: 13px;
            font-weight: 400;
            line-height: 20px;
            text-align: start;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            cursor: pointer;
          }
          .cc-img-menu-item:hover:not(:disabled),
          .cc-img-menu-item:focus-visible {
            background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06));
            outline: none;
          }
          .cc-img-menu-item.is-selected {
            background: var(--dsw-alias-interactive-bg-active, rgba(255, 255, 255, 0.09));
          }
          .cc-img-menu-item-main {
            display: flex;
            align-items: baseline;
            gap: 6px;
            min-width: 0;
            flex: 1;
            overflow: hidden;
          }
          .cc-img-menu-item-name {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            color: var(--dsw-alias-label-primary, #ECECEC);
            font-weight: 500;
          }
          .cc-img-menu-item-meta {
            white-space: nowrap;
            flex: none;
            font-size: 12px;
            color: var(--dsw-alias-label-tertiary, #9E9E9E);
            font-variant-numeric: tabular-nums;
          }
          .cc-img-menu-item svg {
            color: #8AB4F8;
            flex: none;
          }
          .cc-img-menu-check-pad {
            width: 14px;
            height: 14px;
            flex: none;
          }

          /* ---- Top-Right Quiet Workspace Context & Explore Dock ---- */
          .cc-top-dock {
            position: fixed;
            top: 10px;
            right: 16px;
            z-index: 12;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            pointer-events: auto;
            -webkit-app-region: no-drag;
          }
          .cc-dock-btn {
            height: 28px;
            padding: 0 10px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.08);
            background: rgba(24, 24, 26, 0.86);
            backdrop-filter: blur(8px);
            color: #9E9E9E;
            font-size: 12px;
            font-weight: 500;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            transition: background-color 150ms var(--cc-ease-gemini), border-color 150ms var(--cc-ease-gemini), color 150ms var(--cc-ease-gemini);
          }
          .cc-dock-btn:hover,
          .cc-dock-btn.is-open {
            background: #242426;
            border-color: rgba(255, 255, 255, 0.16);
            color: #ECECEC;
          }
          .cc-dock-cnt {
            font-size: 11px;
            font-weight: 500;
            color: #9E9E9E;
            font-variant-numeric: tabular-nums;
          }
          .cc-dock-ico-btn {
            position: relative;
            width: 28px;
            height: 28px;
            padding: 0;
            border-radius: 8px;
            border: 1px solid transparent;
            background: transparent;
            color: #6E6E73;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: background-color 150ms var(--cc-ease-gemini), border-color 150ms var(--cc-ease-gemini), color 150ms var(--cc-ease-gemini);
          }
          .cc-dock-ico-btn:hover,
          .cc-dock-ico-btn.is-open {
            background: #242426;
            border-color: rgba(255, 255, 255, 0.12);
            color: #ECECEC;
          }
          .cc-dock-dot {
            position: absolute;
            top: 4px;
            right: 4px;
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #E5534B;
          }
          .cc-dock-pop {
            position: absolute;
            top: calc(100% + 6px);
            right: 0;
            width: 232px;
            padding: 6px;
            border-radius: 12px;
            background: #1C1C1E;
            border: 1px solid rgba(255, 255, 255, 0.12);
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.54);
            z-index: 90;
            animation: ccGeminiPopoverIn 150ms var(--cc-ease-gemini) both;
          }
          .cc-dock-pop-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 6px 8px 4px;
          }
          .cc-dock-pop-title {
            font-size: 12px;
            font-weight: 600;
            color: #ECECEC;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            min-width: 0;
            flex: 1;
          }
          .cc-dock-pop-tools {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
          }
          .cc-dock-pop-sub {
            font-size: 11px;
            font-weight: 500;
            color: #6E6E73;
            padding: 4px 10px 2px;
          }
          .cc-dock-item-cnt {
            font-size: 11px;
            font-weight: 500;
            color: #9E9E9E;
            font-variant-numeric: tabular-nums;
          }
          .cc-dock-badge {
            background: #E5534B;
            color: #fff;
            font-size: 11px;
            font-weight: 600;
            padding: 0 5px;
            border-radius: 999px;
            line-height: 16px;
            min-width: 16px;
            text-align: center;
            font-variant-numeric: tabular-nums;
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
            transform: translateY(-1px);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
          }

          /* ---- Dark Shimmer Loading ---- */
          [aria-busy="true"] [role="status"],
          [data-dsh-skeleton] {
            background: linear-gradient(90deg, rgba(255, 255, 255, 0.04) 25%, rgba(255, 255, 255, 0.09) 50%, rgba(255, 255, 255, 0.04) 75%);
            background-size: 200% 100%;
            animation: ccGeminiShimmerWave 1.6s linear infinite;
          }

          main {
            background:
              radial-gradient(660px 380px at 50% 48%, rgba(22, 34, 76, 0.34), transparent 72%),
              #121213 !important;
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
