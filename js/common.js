// 首页和个人介绍页共享的主题与语言逻辑。

// 主题相关函数

// 在页面加载前就检查并应用主题，避免闪烁
(function() {
    // 检查localStorage中的主题偏好
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    // 设置初始主题类
    if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark-theme');
    } else if (savedTheme === 'light') {
        document.documentElement.classList.add('light-theme');
    } else {
        // auto模式或没有保存的主题时，根据系统设置应用主题
        if (prefersDark) {
            document.documentElement.classList.add('dark-theme');
        } else {
            document.documentElement.classList.add('light-theme');
        }
    }
})();

// 更新主题显示
function updateThemeDisplay(theme) {
    const themeToggle = document.getElementById('themeToggle');
    
    // 更新SVG图标显示（针对about.html）
    if (themeToggle) {
        const sunIcon = themeToggle.querySelector('.sun-icon');
        const moonIcon = themeToggle.querySelector('.moon-icon');
        const autoIcon = themeToggle.querySelector('.auto-icon');
        
        // 移除所有active类
        if (sunIcon) sunIcon.classList.remove('active');
        if (moonIcon) moonIcon.classList.remove('active');
        if (autoIcon) autoIcon.classList.remove('active');
        
        // 根据当前主题添加active类
        if (theme === 'light') {
            if (sunIcon) sunIcon.classList.add('active');
        } else if (theme === 'dark') {
            if (moonIcon) moonIcon.classList.add('active');
        } else {
            if (autoIcon) autoIcon.classList.add('active');
        }
    }
}

// 根据系统主题更新
function updateThemeBySystem() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'auto' || !savedTheme) {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (prefersDark) {
            document.documentElement.classList.add('dark-theme');
            document.documentElement.classList.remove('light-theme');
        } else {
            document.documentElement.classList.add('light-theme');
            document.documentElement.classList.remove('dark-theme');
        }
    }
}

// 初始化主题显示
function initThemeDisplay() {
    const savedTheme = localStorage.getItem('theme');
    
    // 监听系统主题变化
    const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    darkModeMediaQuery.addEventListener('change', updateThemeBySystem);
    
    if (savedTheme) {
        updateThemeDisplay(savedTheme);
    } else {
        updateThemeDisplay('auto');
    }
}

// 切换主题
function toggleTheme() {
    const currentTheme = localStorage.getItem('theme');
    let nextTheme;
    
    if (currentTheme === 'dark') {
        nextTheme = 'light';
    } else if (currentTheme === 'light') {
        nextTheme = 'auto';
    } else {
        nextTheme = 'dark';
    }
    
    localStorage.setItem('theme', nextTheme);
    
    // 应用新主题
    if (nextTheme === 'dark') {
        document.documentElement.classList.add('dark-theme');
        document.documentElement.classList.remove('light-theme');
    } else if (nextTheme === 'light') {
        document.documentElement.classList.add('light-theme');
        document.documentElement.classList.remove('dark-theme');
    } else {
        updateThemeBySystem();
    }
    
    updateThemeDisplay(nextTheme);
}

// 页面中的简体中文是每个绑定的初始值，JSON 只提供译文。
(() => {
    const sourceLanguage = 'zh-CN';
    const languageTags = { zh: sourceLanguage, 'zh-tw': 'zh-Hant', en: 'en', wyw: 'lzh' };
    const localeDirectory = new URL('../locales/', document.currentScript.src);
    const localeRequests = new Map();

    function browserLanguage() {
        const language = navigator.language || '';
        return /^zh(?:-[a-z0-9]+)*-(?:tw|hk)(?:-|$)/i.test(language) ? 'zh-tw' : 'zh';
    }

    function loadLocale(language) {
        if (!localeRequests.has(language)) {
            const request = fetch(new URL(`${language}.json`, localeDirectory))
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
        } else {
            element.textContent = value;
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
        const widthProbe = document.createElement('div');
        widthProbe.className = 'language-select-copy';
        widthProbe.setAttribute('aria-hidden', 'true');
        select.parentElement.appendChild(widthProbe);
        let latestSelection = 0;

        async function showLanguage(preference) {
            const selection = ++latestSelection;
            const systemLanguage = browserLanguage();
            const target = preference === 'auto' ? systemLanguage : preference;
            const locale = target === 'zh' ? null : await loadLocale(target);
            if (selection !== latestSelection) return;

            const translations = bindings.map(binding => translatedValue(locale, binding.key));
            const language = translations.some(value => value !== null) ? target : 'zh';
            const pageLanguage = languageTags[language];
            document.documentElement.lang = pageLanguage;
            bindings.forEach((binding, index) => renderBinding(binding, translations[index], pageLanguage));

            autoOption.append(` (${options.get(systemLanguage).textContent})`);
            widthProbe.textContent = options.get(preference).textContent;
            select.style.width = `${widthProbe.offsetWidth + 10}px`;
            translationNote.hidden = language !== 'en';
        }

        function changeLanguage(preference) {
            select.value = preference;
            localStorage.setItem('language', preference);
            void showLanguage(preference);
        }

        select.addEventListener('change', () => changeLanguage(select.value));
        translationNote.querySelector('button').addEventListener('click', () => changeLanguage('zh'));
        window.addEventListener('languagechange', () => void showLanguage(select.value));

        const savedPreference = localStorage.getItem('language');
        select.value = options.has(savedPreference) ? savedPreference : 'auto';
        void showLanguage(select.value);
    });
})();
