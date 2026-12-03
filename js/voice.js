/* 몽글 홀덤 — 효과음(Web Audio) + 한국어 음성(speechSynthesis) */
(function (global) {
  'use strict';

  const Voice = {
    ctx: null,
    enabled: true,
    unlocked: false,
    log: [],
    speechOk: typeof global.speechSynthesis !== 'undefined' && typeof global.SpeechSynthesisUtterance === 'function',

    _record(type, text) {
      this.log.push({ type, text: text || '', at: Date.now() });
      if (this.log.length > 120) this.log.shift();
    },

    ctxMake() {
      if (this.ctx) return this.ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
      return this.ctx;
    },

    /** iOS/Safari 오디오 잠금 해제 — 첫 터치에서 한 번 호출 */
    unlock() {
      const ctx = this.ctxMake();
      if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      if (this.speechOk && !this.unlocked) {
        try {
          const u = new global.SpeechSynthesisUtterance(' ');
          u.volume = 0;
          u.lang = 'ko-KR';
          global.speechSynthesis.speak(u);
        } catch (e) {}
      }
      this.unlocked = true;
      return !!ctx;
    },

    tone(freq, dur, type, gain, delay) {
      const ctx = this.ctxMake();
      if (!ctx) return;
      try {
        const t = ctx.currentTime + (delay || 0);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.05), t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.03);
      } catch (e) {}
    },

    beep(kind) {
      if (!this.enabled) return;
      this._record('beep', kind);
      const ctx = this.ctxMake();
      if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      switch (kind) {
        case 'chip':
          this.tone(1180, 0.09, 'triangle', 0.05, 0);
          this.tone(1560, 0.07, 'triangle', 0.035, 0.035);
          this.tone(880, 0.12, 'sine', 0.03, 0.06);
          break;
        case 'card':
          this.tone(520, 0.06, 'sine', 0.05, 0);
          this.tone(760, 0.05, 'sine', 0.03, 0.03);
          break;
        case 'win':
          [660, 830, 990, 1320].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.05, i * 0.09));
          break;
        case 'fold':
          this.tone(300, 0.14, 'sine', 0.04, 0);
          this.tone(220, 0.18, 'sine', 0.035, 0.06);
          break;
        case 'pop':
          this.tone(920, 0.07, 'sine', 0.045, 0);
          this.tone(1240, 0.06, 'sine', 0.03, 0.04);
          break;
        case 'click':
        default:
          this.tone(430, 0.05, 'sine', 0.04, 0);
      }
    },

    speak(text) {
      if (!this.enabled || !text) return;
      this._record('speak', text);
      if (!this.speechOk) return;
      try {
        const ss = global.speechSynthesis;
        ss.cancel();
        const u = new global.SpeechSynthesisUtterance(text);
        u.lang = 'ko-KR';
        u.rate = 1.04;
        u.pitch = 1.2;
        u.volume = 1;
        const voices = ss.getVoices ? ss.getVoices() : [];
        const ko = voices.find(v => v && /^ko/i.test(v.lang || '')) || null;
        if (ko) u.voice = ko;
        ss.speak(u);
      } catch (e) {}
    }
  };

  global.Voice = Voice;
})(window);
