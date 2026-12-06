// 交互粒子场：星座连线 + 指针引力 + 涟漪冲击 + 滚动视差 + 主题联动。
// 纯增强层：画布缺失、脚本失败或用户偏好减弱动效时，页面照常可用。

(() => {
    'use strict';

    const canvas = document.getElementById('field');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const root = document.documentElement;
    const allowsMotion = () => root.dataset.motion === 'full';
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    const LINK_DISTANCE = 132;
    const POINTER_RADIUS = 190;
    const POINTER_PULL = 0.055;
    const RIPPLE_WIDTH = 52;
    const RIPPLE_SPEED = 11;
    const MAX_SPEED = 3.2;
    const SETTLE = 0.045; // 速度回落到巡航速度的每帧比例

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles = [];
    let ripples = [];
    let palette = { dot: '0, 92, 190', dotAlpha: 0.5, link: '0, 92, 190', linkAlpha: 0.15 };
    let frame = 0;
    let running = false;
    let lastTime = 0;
    let scrollVelocity = 0;
    let lastScrollY = window.scrollY;

    const pointer = { x: 0, y: 0, active: false, eased: 0 };

    // ───────────── 主题令牌 ─────────────

    function readPalette() {
        const style = getComputedStyle(root);
        const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
        const dotAlpha = parseFloat(read('--field-dot-alpha', String(palette.dotAlpha)));
        const linkAlpha = parseFloat(read('--field-link-alpha', String(palette.linkAlpha)));

        palette = {
            dot: read('--field-dot', palette.dot),
            dotAlpha: Number.isFinite(dotAlpha) ? dotAlpha : palette.dotAlpha,
            link: read('--field-link', palette.link),
            linkAlpha: Number.isFinite(linkAlpha) ? linkAlpha : palette.linkAlpha,
        };
    }

    // ───────────── 粒子 ─────────────

    function particleCount() {
        // 面积决定数量，手机与高分屏不会过载。
        const byArea = Math.round((width * height) / 15500);
        const cap = width < 720 ? 46 : 120;
        return Math.max(18, Math.min(cap, byArea));
    }

    function createParticle() {
        const depth = 0.35 + Math.random() * 0.65; // 景深：越靠前越亮、越快
        return {
            x: Math.random() * width,
            y: Math.random() * height,
            vx: 0,
            vy: 0,
            bx: (Math.random() - 0.5) * 0.34 * depth, // 巡航速度
            by: (Math.random() - 0.5) * 0.34 * depth,
            r: 0.6 + Math.random() * 1.5 * depth,
            depth,
            phase: Math.random() * Math.PI * 2,
        };
    }

    function seed() {
        particles = Array.from({ length: particleCount() }, createParticle);
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const target = particleCount();
        if (!particles.length) {
            seed();
        } else if (particles.length < target) {
            particles.push(...Array.from({ length: target - particles.length }, createParticle));
        } else if (particles.length > target) {
            particles.length = target;
        }
    }

    // ───────────── 涟漪 ─────────────

    function burst(x, y, strength = 1) {
        if (!running) return;
        ripples.push({ x, y, r: 0, life: 1, strength });
        if (ripples.length > 4) ripples.shift();
    }

    function burstFromElement(element) {
        if (!element) return;
        const rect = element.getBoundingClientRect();
        burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 1);
    }

    // ───────────── 绘制 ─────────────

    function drawLinks() {
        const limitSq = LINK_DISTANCE * LINK_DISTANCE;
        ctx.lineWidth = 1;

        for (let i = 0; i < particles.length; i += 1) {
            const a = particles[i];
            for (let j = i + 1; j < particles.length; j += 1) {
                const b = particles[j];
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const distanceSq = dx * dx + dy * dy;
                if (distanceSq > limitSq) continue;

                const strength = 1 - Math.sqrt(distanceSq) / LINK_DISTANCE;
                ctx.strokeStyle = `rgba(${palette.link}, ${(palette.linkAlpha * strength).toFixed(3)})`;
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            }
        }
    }

    function drawPointerLinks() {
        if (pointer.eased < 0.02) return;
        const limitSq = POINTER_RADIUS * POINTER_RADIUS;

        for (const p of particles) {
            const dx = pointer.x - p.x;
            const dy = pointer.y - p.y;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq > limitSq) continue;

            const strength = (1 - Math.sqrt(distanceSq) / POINTER_RADIUS) * pointer.eased;
            ctx.strokeStyle = `rgba(${palette.link}, ${(palette.linkAlpha * 1.9 * strength).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
        }
    }

    function drawRipples() {
        for (const ripple of ripples) {
            ctx.strokeStyle = `rgba(${palette.link}, ${(palette.linkAlpha * 2.6 * ripple.life).toFixed(3)})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(ripple.x, ripple.y, ripple.r, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    function drawDots() {
        for (const p of particles) {
            const twinkle = 0.72 + 0.28 * Math.sin(p.phase);
            const alpha = palette.dotAlpha * p.depth * twinkle;

            // 近景粒子带一圈柔光，远景只有实心点。
            if (p.depth > 0.78) {
                ctx.fillStyle = `rgba(${palette.dot}, ${(alpha * 0.16).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * 4.2, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = `rgba(${palette.dot}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // ───────────── 运动 ─────────────

    function step(delta) {
        const settle = 1 - Math.pow(1 - SETTLE, delta);
        pointer.eased += ((pointer.active ? 1 : 0) - pointer.eased) * 0.08;

        for (const ripple of ripples) {
            ripple.r += RIPPLE_SPEED * delta;
            ripple.life *= Math.pow(0.93, delta);
        }
        ripples = ripples.filter(ripple => ripple.life > 0.04 && ripple.r < Math.hypot(width, height));

        for (const p of particles) {
            // 指针引力
            if (pointer.eased > 0.02) {
                const dx = pointer.x - p.x;
                const dy = pointer.y - p.y;
                const distanceSq = dx * dx + dy * dy;
                if (distanceSq < POINTER_RADIUS * POINTER_RADIUS && distanceSq > 1) {
                    const distance = Math.sqrt(distanceSq);
                    const pull = (1 - distance / POINTER_RADIUS) * POINTER_PULL * pointer.eased * p.depth;
                    p.vx += (dx / distance) * pull * delta;
                    p.vy += (dy / distance) * pull * delta;
                }
            }

            // 涟漪冲击：波前扫过粒子时向外推
            for (const ripple of ripples) {
                const dx = p.x - ripple.x;
                const dy = p.y - ripple.y;
                const distance = Math.hypot(dx, dy) || 1;
                const band = Math.abs(distance - ripple.r);
                if (band > RIPPLE_WIDTH) continue;
                const push = (1 - band / RIPPLE_WIDTH) * ripple.life * ripple.strength * 0.85 * p.depth;
                p.vx += (dx / distance) * push * delta;
                p.vy += (dy / distance) * push * delta;
            }

            // 滚动视差：页面滚动时粒子按景深反向漂移
            p.vy -= scrollVelocity * 0.045 * p.depth * delta;

            // 回落巡航速度
            p.vx += (p.bx - p.vx) * settle;
            p.vy += (p.by - p.vy) * settle;

            const speed = Math.hypot(p.vx, p.vy);
            if (speed > MAX_SPEED) {
                p.vx = (p.vx / speed) * MAX_SPEED;
                p.vy = (p.vy / speed) * MAX_SPEED;
            }

            p.x += p.vx * delta;
            p.y += p.vy * delta;
            p.phase += 0.012 * delta;

            // 环形包裹，进出屏幕不跳变。
            if (p.x < -12) p.x = width + 12;
            else if (p.x > width + 12) p.x = -12;
            if (p.y < -12) p.y = height + 12;
            else if (p.y > height + 12) p.y = -12;
        }

        scrollVelocity *= Math.pow(0.84, delta);
    }

    function render() {
        ctx.clearRect(0, 0, width, height);
        drawLinks();
        drawPointerLinks();
        drawRipples();
        drawDots();
    }

    // ───────────── 循环 ─────────────

    function tick(now) {
        if (!running) return;
        // 以 60fps 为基准归一化，高刷屏不会加速。
        const delta = lastTime ? Math.min((now - lastTime) / 16.667, 2.4) : 1;
        lastTime = now;

        if (!document.hidden) {
            step(delta);
            render();
        }
        frame = requestAnimationFrame(tick);
    }

    function start() {
        if (running) return;
        readPalette();
        resize();
        lastScrollY = window.scrollY;
        running = true;
        lastTime = 0;
        if (!document.hidden) frame = requestAnimationFrame(tick);
    }

    function stop() {
        running = false;
        cancelAnimationFrame(frame);
        ctx.clearRect(0, 0, width, height);
        ripples = [];
        particles = [];
        pointer.active = false;
        pointer.eased = 0;
        scrollVelocity = 0;
    }

    function applyMotionPreference() {
        if (allowsMotion()) start();
        else if (running) stop();
    }

    // ───────────── 事件 ─────────────

    function onPointerMove(event) {
        if (!running || !finePointer.matches) return;
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.active = true;
    }

    function onPointerLeave() {
        pointer.active = false;
    }

    function onScroll() {
        if (!running) return;
        const current = window.scrollY;
        const deltaY = current - lastScrollY;
        lastScrollY = current;
        // 累积并限幅，连续滚动时粒子持续漂移但不会失控。
        scrollVelocity = Math.max(-60, Math.min(60, scrollVelocity + deltaY * 0.35));
    }

    window.addEventListener('resize', () => { if (running) resize(); }, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave);
    window.addEventListener('scroll', onScroll, { passive: true });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelAnimationFrame(frame);
        } else if (running) {
            lastTime = 0;
            frame = requestAnimationFrame(tick);
        }
    });

    document.addEventListener('motionchange', applyMotionPreference);

    // 主题切换：从外观控件位置发出一圈涟漪，粒子随之散开再回落。
    document.addEventListener('themechange', () => {
        if (!running) return;
        readPalette();
        burstFromElement(document.getElementById('themeToggle'));
    });

    // 点击主行动按钮或卡片入口时，在指针处激起一圈涟漪。
    document.addEventListener('click', event => {
        if (!running) return;
        const target = event.target.closest?.('.profile-cta, .card-link');
        if (!target) return;
        if (event.clientX || event.clientY) {
            burst(event.clientX, event.clientY, 0.7);
        } else {
            burstFromElement(target);
        }
    });

    applyMotionPreference();
})();
