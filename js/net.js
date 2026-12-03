/* 몽글 홀덤 — PeerJS(WebRTC) 연결. 방장 브라우저가 서버 역할을 합니다. */
(function (global) {
  'use strict';

  const PREFIX = 'mongle-holdem-v1-';
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function makeCode(n) {
    let s = '';
    for (let i = 0; i < (n || 5); i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    return s;
  }

  const ICE = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  const Net = {
    role: 'offline',
    peer: null,
    conn: null,          // 게스트용
    conns: new Map(),    // 방장용 playerId -> DataConnection
    code: null,
    ready: false,
    handlers: {},

    available() {
      return typeof global.Peer === 'function' && !global.__peerloadfailed;
    },

    host(code, handlers) {
      this.role = 'host';
      this.code = code;
      this.handlers = handlers || {};
      return new Promise((resolve) => {
        if (!this.available()) { resolve({ ok: false, reason: 'unavailable' }); return; }
        let settled = false;
        let peer;
        try { peer = new global.Peer(PREFIX + code, { debug: 0, config: ICE }); }
        catch (e) { resolve({ ok: false, reason: 'unavailable' }); return; }
        this.peer = peer;
        const timer = setTimeout(() => {
          if (!settled) { settled = true; resolve({ ok: false, reason: 'timeout' }); }
        }, 12000);

        peer.on('open', (id) => {
          if (settled) return;
          settled = true; clearTimeout(timer);
          this.ready = true;
          resolve({ ok: true, id });
        });
        peer.on('error', (err) => {
          if (!settled) {
            settled = true; clearTimeout(timer);
            resolve({ ok: false, reason: err && err.type ? err.type : 'error', err });
            return;
          }
          if (this.handlers.onError) this.handlers.onError(err);
        });
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
        peer.on('connection', (conn) => {
          conn.on('data', (d) => { if (this.handlers.onData) this.handlers.onData(conn, d); });
          conn.on('close', () => { if (this.handlers.onClose) this.handlers.onClose(conn); });
          conn.on('error', () => {});
        });
      });
    },

    connect(code, handlers) {
      this.role = 'guest';
      this.code = code;
      this.handlers = handlers || {};
      return new Promise((resolve) => {
        if (!this.available()) { resolve({ ok: false, reason: 'unavailable' }); return; }
        let settled = false;
        let peer;
        try { peer = new global.Peer({ debug: 0, config: ICE }); }
        catch (e) { resolve({ ok: false, reason: 'unavailable' }); return; }
        this.peer = peer;
        const timer = setTimeout(() => {
          if (!settled) { settled = true; resolve({ ok: false, reason: 'timeout' }); }
        }, 15000);

        peer.on('open', () => {
          let conn;
          try { conn = peer.connect(PREFIX + code, { reliable: true }); }
          catch (e) { if (!settled) { settled = true; clearTimeout(timer); resolve({ ok: false, reason: 'error' }); } return; }
          this.conn = conn;
          conn.on('open', () => {
            if (settled) return;
            settled = true; clearTimeout(timer);
            this.ready = true;
            resolve({ ok: true, conn });
          });
          conn.on('data', (d) => { if (this.handlers.onData) this.handlers.onData(conn, d); });
          conn.on('close', () => { if (this.handlers.onClose) this.handlers.onClose(conn); });
          conn.on('error', (e) => { if (this.handlers.onError) this.handlers.onError(e); });
        });
        peer.on('error', (err) => {
          if (!settled) {
            settled = true; clearTimeout(timer);
            resolve({ ok: false, reason: err && err.type ? err.type : 'error', err });
            return;
          }
          if (this.handlers.onError) this.handlers.onError(err);
        });
      });
    },

    bind(playerId, conn) {
      conn._playerId = playerId;
      this.conns.set(playerId, conn);
    },

    unbind(playerId) { this.conns.delete(playerId); },
    playerIdOf(conn) { return conn && conn._playerId; },

    sendTo(playerId, msg) {
      const c = this.conns.get(playerId);
      if (c && c.open) { try { c.send(msg); } catch (e) {} }
    },
    sendGuest(msg) {
      if (this.conn && this.conn.open) { try { this.conn.send(msg); } catch (e) {} }
    },

    close() {
      try { if (this.conn) this.conn.close(); } catch (e) {}
      try { this.conns.forEach(c => c.close()); } catch (e) {}
      this.conns.clear();
      try { if (this.peer) this.peer.destroy(); } catch (e) {}
      this.peer = null; this.conn = null; this.ready = false; this.role = 'offline';
    }
  };

  global.Net = Net;
  global.makeRoomCode = makeCode;
})(window);
