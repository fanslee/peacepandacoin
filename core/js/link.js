/* Serverless 2-Phone Link — WebRTC DataChannel with manual Offer/Answer codes.
 * Host runs the authoritative simulation; Guest sends input and renders snapshots.
 * Requires HTTPS (GitHub Pages / Cloudflare Pages). Zero backend, zero signaling server.
 */
(function () {
  'use strict';

  const ICE_STUN = [{ urls: 'stun:stun.l.google.com:19302' }];

  function encode(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'PPC1:' + btoa(bin);
  }
  function decode(code) {
    const raw = String(code || '').trim().replace(/\s+/g, '');
    if (!raw.startsWith('PPC1:')) throw new Error('Invalid link code. Must start with PPC1:');
    const bin = atob(raw.slice(5));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function waitIce(pc, timeoutMs) {
    return new Promise(resolve => {
      if (pc.iceGatheringState === 'complete') return resolve();
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        pc.removeEventListener('icegatheringstatechange', check);
        clearTimeout(timer);
        resolve();
      };
      const check = () => { if (pc.iceGatheringState === 'complete') finish(); };
      pc.addEventListener('icegatheringstatechange', check);
      const timer = setTimeout(finish, timeoutMs || 3000);
    });
  }

  class Link {
    constructor(opts) {
      opts = opts || {};
      this.role = opts.role || 'host';
      this.useStun = !!opts.useStun;
      this.pc = null;
      this.dc = null;
      this.status = 'idle';
      this.onStatus = opts.onStatus || function () {};
      this.onOpen = opts.onOpen || function () {};
      this.onClose = opts.onClose || function () {};
      this.onState = opts.onState || function () {};
      this.onStart = opts.onStart || function () {};
      this.onRemoteInput = opts.onRemoteInput || function () {};
      this.remoteInput = null;
      this.config = null;
      this.lastStateAt = 0;
    }

    _makePC() {
      const pc = new RTCPeerConnection({ iceServers: this.useStun ? ICE_STUN : [] });
      this.pc = pc;
      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        this.status = s;
        this.onStatus(s);
        if (s === 'failed' || s === 'disconnected' || s === 'closed') this.onClose(s);
      };
      return pc;
    }

    _wireChannel(dc) {
      this.dc = dc;
      dc.onopen = () => {
        this.status = 'connected';
        this.onStatus('connected');
        this.onOpen();
        if (this.role === 'host' && this.config) this.send({ t: 'hello', config: this.config });
      };
      dc.onclose = () => { this.status = 'closed'; this.onStatus('closed'); this.onClose('closed'); };
      dc.onmessage = ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.t === 'hello') {
          this.config = msg.config;
          this.onStart(msg.config);
        } else if (msg.t === 'input') {
          this.remoteInput = msg.input;
          this.onRemoteInput(msg.input);
        } else if (msg.t === 'state') {
          this.lastStateAt = performance.now();
          this.onState(msg.state);
        } else if (msg.t === 'ping') {
          this.send({ t: 'pong' });
        }
      };
    }

    async createOffer(config) {
      if (!window.RTCPeerConnection) throw new Error('WebRTC is unavailable. Open this page over HTTPS.');
      this.config = config || null;
      const pc = this._makePC();
      const dc = pc.createDataChannel('ppc', { ordered: false, maxRetransmits: 0 });
      this._wireChannel(dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIce(pc, 3500);
      this.status = 'offer-ready';
      this.onStatus(this.status);
      return encode({ type: 'offer', sdp: pc.localDescription.sdp });
    }

    async acceptOffer(code) {
      if (!window.RTCPeerConnection) throw new Error('WebRTC is unavailable. Open this page over HTTPS.');
      const data = decode(code);
      if (data.type !== 'offer') throw new Error('This code is not an Offer. Paste the host Offer code.');
      const pc = this._makePC();
      pc.ondatachannel = ev => this._wireChannel(ev.channel);
      await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIce(pc, 3500);
      this.status = 'answer-ready';
      this.onStatus(this.status);
      return encode({ type: 'answer', sdp: pc.localDescription.sdp });
    }

    async acceptAnswer(code) {
      const data = decode(code);
      if (data.type !== 'answer') throw new Error('This code is not an Answer. Paste the guest Answer code.');
      await this.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      this.status = 'connecting';
      this.onStatus(this.status);
    }

    send(obj) {
      if (this.dc && this.dc.readyState === 'open') {
        try { this.dc.send(JSON.stringify(obj)); } catch (e) { /* ignore backpressure */ }
      }
    }

    sendState(snapshot) { this.send({ t: 'state', state: snapshot }); }
    sendInput(input) { this.send({ t: 'input', input }); }

    close() {
      if (this.dc) { try { this.dc.close(); } catch (e) {} }
      if (this.pc) { try { this.pc.close(); } catch (e) {} }
      this.dc = null; this.pc = null;
      this.status = 'closed';
      this.onStatus('closed');
    }
  }

  window.PCLink = Link;
  window.PCLinkCodec = { encode, decode };
})();
