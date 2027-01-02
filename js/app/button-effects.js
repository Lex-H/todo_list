// 按鈕的漣漪效果、關閉視窗的音效。

// ── 全域 Ripple 漣漪效果 ──
document.addEventListener('pointerdown', e => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    if (btn.classList.contains('drag-handle')) return;
    if (btn.classList.contains('check-box')) return;
    if (btn.classList.contains('voice-avatar-control')) return;
    const cs = getComputedStyle(btn);
    if (cs.position === 'static') btn.style.position = 'relative';
    if (cs.overflow === 'visible') btn.style.overflow = 'hidden';
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2.6;
    const ripple = document.createElement('span');
    ripple.className = 'ripple-el';
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - rect.left - size / 2}px;top:${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    setTimeout(() => ripple.remove(), 600);
});

// ── Dialog 關閉音效 ──
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => sfx.close()));
