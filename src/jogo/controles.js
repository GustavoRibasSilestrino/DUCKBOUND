// Entradas: teclado, mouse, toque e controle (gamepad). Tudo vira { x, z, corre, pulo, pulou }.
export class Controles {
  constructor(tela) {
    this.t = new Set(); this.x = this.z = 0; this.corre = this.pulo = this.pulou = false; this.olhaX = this.olhaY = this.zoom = 0; this.ativo = false; this.toque = { x: 0, z: 0, pulo: false }; this.tela = tela; this.antes = false; this.arrasta = null;
    addEventListener('keydown', (e) => { if (e.target.closest?.('.lil-gui')) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.ativo) e.preventDefault(); if (!e.repeat && e.code === 'Space') this.fila = true; this.t.add(e.code); });
    addEventListener('keyup', (e) => this.t.delete(e.code)); addEventListener('blur', () => this.t.clear());
    tela.addEventListener('pointerdown', (e) => { if (!this.ativo) return; tela.focus({ preventScroll: true }); if (e.pointerType === 'mouse' && !this.livre) { try { tela.requestPointerLock?.()?.catch?.(() => {}); } catch { /* sem trava de ponteiro: arrastar continua valendo */ } } this.arrasta = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', (e) => { if (!this.ativo) return; if (document.pointerLockElement === tela) { this.olhaX += e.movementX; this.olhaY += e.movementY; } else if (this.arrasta?.id === e.pointerId) { const k = e.pointerType === 'mouse' ? 1 : 1.9; this.olhaX += (e.clientX - this.arrasta.x) * k; this.olhaY += (e.clientY - this.arrasta.y) * k; this.arrasta.x = e.clientX; this.arrasta.y = e.clientY; } });
    const solta = (e) => { if (this.arrasta?.id === e.pointerId) this.arrasta = null; }; addEventListener('pointerup', solta); addEventListener('pointercancel', solta); tela.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY); }, { passive: true });
    const al = document.getElementById('alavanca'), bo = al.firstElementChild, pu = document.getElementById('t-pulo'); let id = null; const mexe = (e) => { const r = al.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 50, z = (e.clientY - r.top - r.height / 2) / 50; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } this.toque.x = x; this.toque.z = z; bo.style.transform = `translate(${x * 40}px,${z * 40}px)`; };
    al.addEventListener('pointerdown', (e) => { id = e.pointerId; al.setPointerCapture(id); mexe(e); }); al.addEventListener('pointermove', (e) => e.pointerId === id && mexe(e)); const fim = () => { id = null; this.toque.x = this.toque.z = 0; bo.style.transform = ''; }; al.addEventListener('pointerup', fim); al.addEventListener('pointercancel', fim);
    pu.addEventListener('pointerdown', () => { this.toque.pulo = true; this.fila = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) pu.addEventListener(n, () => (this.toque.pulo = false));
  }
  le() {
    const t = this.t, k = (...c) => c.some((q) => t.has(q)); let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.toque.x, z = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + this.toque.z, pulo = k('Space') || this.toque.pulo, corre = k('ShiftLeft', 'ShiftRight') || Math.hypot(this.toque.x, this.toque.z) > 0.92;
    const g = [...(navigator.getGamepads?.() ?? [])].find((q) => q?.connected && q.mapping === 'standard'); if (g) { const m = (v) => (Math.abs(v) < 0.16 ? 0 : v); x += m(g.axes[0]); z += m(g.axes[1]); this.olhaX += m(g.axes[2]) * 15; this.olhaY += m(g.axes[3]) * 11; pulo ||= g.buttons[0].pressed; corre ||= g.buttons[2].pressed || g.buttons[7].pressed; }
    this.pulou = this.fila || (pulo && !this.antes); this.fila = false; this.antes = pulo; if (!this.ativo) { x = z = 0; pulo = this.pulou = corre = false; } this.x = x; this.z = z; this.pulo = pulo; this.corre = corre; return this;
  }
}
