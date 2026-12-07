// 首页和个人介绍页共享的外观、动效与语言逻辑。
//
// 外观三态：auto 跟随系统 / light 手动浅色 / dark 手动深色，循环切换。
// 语言四选：auto 跟随浏览器 / zh 简体 / zh-tw 繁体 / en 英文 / wyw 文言文。

// ───────────── 外观 ─────────────

// 页面加载前先应用已保存的外观，避免首屏闪烁。
// common.js 位于 <head> 且同步执行，此时 body 尚不存在，document.body 为 null。
(function applyStoredTheme() {
    const root = document.documentElement;
    const saved = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = saved === 'dark' || (saved !== 'light' && prefersDark);

    root.classList.toggle('dark-theme', dark);
    root.classList.toggle('light-theme', !dark);
    root.dataset.theme = saved === 'light' || saved === 'dark' ? saved : 'auto';
})();

function themeMode() {
    const mode = document.documentElement.dataset.theme;
    return mode === 'light' || mode === 'dark' ? mode : 'auto';
}

function isDarkActive() {
    return document.documentElement.classList.contains('dark-theme');
}

// 把当前模式同步到外观弹出面板与 aria。
function syncThemeUi() {
    const mode = themeMode();

    document.querySelectorAll('#theme-panel [name="theme-mode"]').forEach(option => {
        option.checked = option.value === mode;
    });

    document.dispatchEvent(new CustomEvent('themechange', {
        detail: { mode, dark: isDarkActive() },
    }));
}

function applyThemeFromStorage() {
    const saved = localStorage.getItem('theme');
    const mode = saved === 'light' || saved === 'dark' ? saved : 'auto';
    const root = document.documentElement;
    const dark = mode === 'dark'
        || (mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);

    root.dataset.theme = mode;
    root.classList.toggle('dark-theme', dark);
    root.classList.toggle('light-theme', !dark);
    syncThemeUi();
}

// 只有在 auto 模式下才跟随系统外观变化。
function updateThemeBySystem() {
    if (themeMode() !== 'auto') return;
    setTheme('auto');
}

// 保留旧接口名，避免外部调用方失效；语义与 syncThemeUi 相同。
function updateThemeDisplay(theme) {
    if (theme === 'light' || theme === 'dark' || theme === 'auto') {
        document.documentElement.dataset.theme = theme;
    }
    syncThemeUi();
}

function initThemeDisplay() {
    const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    darkModeMediaQuery.addEventListener('change', updateThemeBySystem);
    window.addEventListener('storage', event => {
        if (event.storageArea !== localStorage || (event.key !== 'theme' && event.key !== null)) return;
        applyThemeFromStorage();
    });
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        applyThemeFromStorage();
    });
    syncThemeUi();
}

// 显式设置外观模式：先记录模式，再落到根节点，最后同步控件。
function setTheme(mode) {
    if (mode !== 'light' && mode !== 'dark' && mode !== 'auto') return;

    const root = document.documentElement;
    localStorage.setItem('theme', mode);
    root.dataset.theme = mode;

    const dark = mode === 'dark'
        || (mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark-theme', dark);
    root.classList.toggle('light-theme', !dark);
    syncThemeUi();
}

// 循环切换：auto → light → dark → auto
function toggleTheme() {
    const next = { auto: 'light', light: 'dark', dark: 'auto' }[themeMode()];
    setTheme(next);
}

// 外观弹出面板：与动效面板一致的开关、单选、Esc 关闭与外部点击关闭。
function bindThemeControl() {
    const picker = document.querySelector('.theme-picker');
    if (!picker) return;
    const trigger = picker.querySelector('#themeToggle');
    const panel = picker.querySelector('#theme-panel');
    if (!trigger || !panel) return;

    const options = Array.from(panel.querySelectorAll('[name="theme-mode"]'));
    if (!options.length) return;

    function setOpen(open, restoreFocus = false) {
        panel.hidden = !open;
        trigger.setAttribute('aria-expanded', String(open));
        if (open) options.find(option => option.checked)?.focus({ preventScroll: true });
        else if (restoreFocus) trigger.focus({ preventScroll: true });
    }

    syncThemeUi();
    picker.hidden = false;
    trigger.addEventListener('click', () => setOpen(panel.hidden));
    panel.addEventListener('change', event => {
        const option = event.target;
        if (options.includes(option)) setTheme(option.value);
    });
    picker.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !panel.hidden) {
            event.preventDefault();
            setOpen(false, true);
        }
    });
    function closeOutside(event) {
        if (!panel.hidden && !picker.contains(event.target)) setOpen(false);
    }
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('pointerdown', closeOutside);
}

// ───────────── 细节动效 ─────────────

// 与主题一样在首屏绘制前同步：没有手动设置时跟随系统。
const motionPreference = (() => {
    const root = document.documentElement;
    const storageKey = 'reduce-motion';
    const system = window.matchMedia('(prefers-reduced-motion: reduce)');
    const navigation = document.createElement('style');
    navigation.textContent = '@view-transition { navigation: auto; }';
    let saved = localStorage.getItem(storageKey);
    let options = [];

    function apply() {
        const reduced = saved === 'true' || (saved !== 'false' && system.matches);
        const preference = saved === 'true' ? 'reduce' : saved === 'false' ? 'full' : 'auto';
        options.forEach(option => { option.checked = option.value === preference; });
        const mode = reduced ? 'reduce' : 'full';
        if (root.dataset.motion === mode) return;

        root.dataset.motion = mode;
        // 跨页过渡必须按文档启用；降低动效时不参与过渡，直接导航。
        if (reduced) navigation.remove();
        else document.head.appendChild(navigation);
        document.dispatchEvent(new Event('motionchange'));
    }

    system.addEventListener('change', apply);
    window.addEventListener('storage', event => {
        if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
        saved = localStorage.getItem(storageKey);
        apply();
    });
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        saved = localStorage.getItem(storageKey);
        apply();
    });
    apply();

    return {
        get reduced() { return root.dataset.motion === 'reduce'; },
        bind() {
            const picker = document.querySelector('.motion-picker');
            if (!picker) return;
            const trigger = picker.querySelector('#motion-toggle');
            const panel = picker.querySelector('#motion-panel');
            options = Array.from(panel.querySelectorAll('[name="motion-mode"]'));

            function setOpen(open, restoreFocus = false) {
                panel.hidden = !open;
                trigger.setAttribute('aria-expanded', String(open));
                if (open) options.find(option => option.checked)?.focus({ preventScroll: true });
                else if (restoreFocus) trigger.focus({ preventScroll: true });
            }

            apply();
            picker.hidden = false;
            trigger.addEventListener('click', () => setOpen(panel.hidden));
            panel.addEventListener('change', event => {
                const option = event.target;
                if (!options.includes(option)) return;
                if (option.value === 'auto') {
                    localStorage.removeItem(storageKey);
                    saved = null;
                } else {
                    saved = String(option.value === 'reduce');
                    localStorage.setItem(storageKey, saved);
                }
                apply();
            });
            picker.addEventListener('keydown', event => {
                if (event.key === 'Escape' && !panel.hidden) {
                    event.preventDefault();
                    setOpen(false, true);
                }
            });
            function closeOutside(event) {
                if (!panel.hidden && !picker.contains(event.target)) setOpen(false);
            }
            document.addEventListener('focusin', closeOutside);
            document.addEventListener('pointerdown', closeOutside);
        },
    };
})();

// 首屏标题逐字入场。后续切换语言时直接展示完整标题。
function splitHeadings() {
    document.querySelectorAll('[data-split]').forEach(heading => {
        const text = heading.textContent;
        if (!text) return;

        heading.setAttribute('aria-label', text);
        heading.classList.add('split-heading');
        heading.textContent = '';

        Array.from(text).forEach((character, index) => {
            const span = document.createElement('span');
            span.className = character.trim() ? 'char' : 'char is-space';
            span.style.setProperty('--i', String(index));
            span.setAttribute('aria-hidden', 'true');
            span.textContent = character;
            heading.appendChild(span);
        });
    });
}

function initScrollReveals() {
    const revealables = Array.from(document.querySelectorAll('[data-reveal]'));
    const topbar = document.querySelector('.topbar');
    const showAll = () => revealables.forEach(element => element.classList.add('is-in'));
    let frame = 0;

    // 每次滚动都按实际位置重新判断，不依赖浏览器何时发出交叉通知。
    function update() {
        frame = 0;
        if (motionPreference.reduced) return;

        // 粘性顶栏会遮住从上方进入的卡片，手机上顶栏还可能换行。
        const top = topbar?.offsetHeight ?? 0;
        const bottom = window.innerHeight;
        for (const element of revealables) {
            const rect = element.getBoundingClientRect();
            if (rect.bottom <= top || rect.top >= bottom) {
                // 完全离开可见区域才复位，从离开的那一侧准备下一次入场。
                element.classList.toggle('reveal-from-top', rect.bottom <= top);
                element.classList.remove('is-in');
            } else {
                element.classList.add('is-in');
            }
        }
    }

    function schedule() {
        if (motionPreference.reduced || frame) return;
        frame = requestAnimationFrame(update);
    }

    function syncReveals() {
        cancelAnimationFrame(frame);
        frame = 0;
        if (motionPreference.reduced) showAll();
        else update();
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    document.addEventListener('motionchange', syncReveals);
    syncReveals();
}

// 标题逐字入场、滚动进场与卡片指针高光。
function initMotion() {
    if (!motionPreference.reduced) splitHeadings();
    initScrollReveals();

    // 指针高光坐标写入 CSS 变量，卡片背景据此绘制光斑。
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        document.addEventListener('pointermove', event => {
            if (motionPreference.reduced) return;
            const card = event.target.closest?.('.card, .profile-cta');
            if (!card) return;
            const rect = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
            card.style.setProperty('--my', `${event.clientY - rect.top}px`);
        }, { passive: true });
    }
}

// 顶栏滚动后出现分隔线。
function initTopbar() {
    const topbar = document.querySelector('.topbar');
    if (!topbar) return;

    const update = () => topbar.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', update, { passive: true });
    update();
}

// ───────────── 语言 ─────────────
// 页面中的简体中文是每个绑定的初始值，JSON 只提供译文。

(() => {
    const sourceLanguage = 'zh-CN';
    const languageTags = { zh: sourceLanguage, 'zh-tw': 'zh-Hant', en: 'en', wyw: 'lzh' };
    const scriptURL = new URL(document.currentScript.src);
    const localeDirectory = new URL('../locales/', scriptURL);
    const localeRequests = new Map();

    function browserLanguage() {
        const language = navigator.language || '';
        return /^zh(?:-[a-z0-9]+)*-(?:tw|hk)(?:-|$)/i.test(language) ? 'zh-tw' : 'zh';
    }

    function loadLocale(language) {
        if (!localeRequests.has(language)) {
            const localeURL = new URL(`${language}.json`, localeDirectory);
            localeURL.search = scriptURL.search;
            const request = fetch(localeURL)
                .then(async response => {
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const locale = await response.json();
                    if (!locale || typeof locale !== 'object' || Array.isArray(locale)) {
                        throw new Error('语言配置必须为 JSON 对象');
                    }
                    return locale;
                })
                .catch(error => {
                    localeRequests.delete(language);
                    console.warn(`加载语言配置 ${language} 失败，已回退到简体中文。`, error);
                    return null;
                });
            localeRequests.set(language, request);
        }
        return localeRequests.get(language);
    }

    function captureBinding(element) {
        const { translateKey: key, translateAttr: attribute } = element.dataset;
        const original = attribute ? element.getAttribute(attribute) : element.textContent;
        return { element, key, attribute, original, originalLang: element.getAttribute('lang') };
    }

    function translatedValue(locale, key) {
        const value = locale && Object.hasOwn(locale, key) ? locale[key] : null;
        return typeof value === 'string' && value.trim() ? value : null;
    }

    function renderBinding(binding, translation, pageLanguage) {
        const { element, attribute, original, originalLang } = binding;
        const value = translation ?? original;
        if (attribute) {
            element.setAttribute(attribute, value);
        } else if (element.textContent !== value) {
            element.textContent = value;
            if (element.classList.contains('split-heading')) {
                element.classList.remove('split-heading');
                element.removeAttribute('aria-label');
            }
        }

        if (pageLanguage !== sourceLanguage) {
            element.lang = translation === null ? sourceLanguage : pageLanguage;
        } else if (originalLang === null) {
            element.removeAttribute('lang');
        } else {
            element.lang = originalLang;
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const select = document.getElementById('language-select');
        if (!select) return;

        const options = new Map(Array.from(select.options, option => [option.value, option]));
        const autoOption = options.get('auto');
        const translationNote = document.getElementById('translation-note');
        const bindings = Array.from(document.querySelectorAll('[data-translate-key]'), captureBinding);
        const label = document.createElement('span');
        label.className = 'lang-label';
        label.setAttribute('aria-hidden', 'true');
        select.before(label);
        const control = select.closest('.lang');
        const particles = control.querySelector('.lang-particles');
        const main = document.querySelector('main');
        let latestSelection = 0;
        let feedbackTimer;
        let animations = [];

        function clearAnimations() {
            animations.forEach(animation => animation.cancel());
            animations = [];
        }

        document.addEventListener('motionchange', clearAnimations);

        function revealLanguage() {
            if (motionPreference.reduced || !main.animate) return;
            animations = [
                particles.animate([
                    { opacity: 1, transform: 'rotate(0deg) scale(.85)' },
                    { opacity: .9, transform: 'rotate(18deg) scale(1.25)', offset: .35 },
                    { opacity: 0, transform: 'rotate(32deg) scale(2.2)' },
                ], { duration: 440, easing: 'ease-out' }),
                main.animate([{ opacity: .78 }, { opacity: 1 }], { duration: 210, easing: 'ease-out' }),
            ];
        }

        async function showLanguage(preference) {
            const selection = ++latestSelection;
            const systemLanguage = browserLanguage();
            const target = preference === 'auto' ? systemLanguage : preference;
            label.textContent = options.get(preference).textContent;
            clearTimeout(feedbackTimer);
            clearAnimations();
            delete control.dataset.feedback;
            if (target !== 'zh') {
                main.setAttribute('aria-busy', 'true');
                // 仅延迟提示的出现；本地原文与已缓存的译文都立即显示。
                feedbackTimer = setTimeout(() => { control.dataset.feedback = 'loading'; }, 160);
            }
            const locale = target === 'zh' ? null : await loadLocale(target);
            if (selection !== latestSelection) return;

            clearTimeout(feedbackTimer);
            const translations = bindings.map(binding => translatedValue(locale, binding.key));
            const language = translations.some(value => value !== null) ? target : 'zh';
            const pageLanguage = languageTags[language];
            const changed = pageLanguage !== document.documentElement.lang;
            document.documentElement.lang = pageLanguage;
            bindings.forEach((binding, index) => renderBinding(binding, translations[index], pageLanguage));

            // 「自动」选项附上当前浏览器语言，宽度随之自适应。
            // renderBinding 已把选项文本重置为译文，这里直接追加不会累积。
            autoOption.append(` (${options.get(systemLanguage).textContent})`);
            label.textContent = options.get(preference).textContent;
            translationNote.hidden = language !== 'en';
            main.removeAttribute('aria-busy');
            delete control.dataset.feedback;
            if (language !== target) {
                control.dataset.feedback = 'fallback';
                feedbackTimer = setTimeout(() => { delete control.dataset.feedback; }, 4000);
            } else if (changed) {
                revealLanguage();
            }
        }

        function changeLanguage(preference) {
            select.value = preference;
            localStorage.setItem('language', preference);
            void showLanguage(preference);
        }

        select.addEventListener('change', () => changeLanguage(select.value));
        translationNote.querySelector('button').addEventListener('click', () => changeLanguage('zh'));
        window.addEventListener('languagechange', () => {
            if (select.value === 'auto') void showLanguage('auto');
        });

        const savedPreference = localStorage.getItem('language');
        select.value = options.has(savedPreference) ? savedPreference : 'auto';
        void showLanguage(select.value);
    });
})();

// ───────────── 启动 ─────────────

document.addEventListener('DOMContentLoaded', () => {
    bindThemeControl();
    initThemeDisplay();
    motionPreference.bind();
    initMotion();
    initTopbar();
});
