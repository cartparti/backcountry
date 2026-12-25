// Save transfer: pack a save into a short-ish text code (or a .json file) and back.
// Code format: "BC1." + base64url(gzip(json))  — or "BC0." + base64url(utf8 json) where the browser has no gzip.
// Both copies of the game (claude.ai page and Home Screen app) read either form, and a plain save .json too.

const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const pipe = async (bytes, T) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(T)).arrayBuffer());

export async function encodeSave(obj) {
  const json = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') {
    try { return 'BC1.' + b64(await pipe(json, new CompressionStream('gzip'))); } catch (e) {}
  }
  return 'BC0.' + b64(json);
}

// Accepts a code, a code with junk around it (a pasted message), or raw save JSON. Throws a readable message.
export async function decodeSave(text) {
  text = String(text || '').trim();
  if (!text) throw new Error('Paste a save code first.');
  let obj;
  if (text[0] === '{') {
    try { obj = JSON.parse(text); } catch (e) { throw new Error("That file isn't a Backcountry save."); }
  } else {
    const m = text.match(/BC([01])\.([A-Za-z0-9_\-\r\n]+)/); // line breaks from a wrapped message are fine; a space ends the code
    if (!m) throw new Error("That doesn't look like a Backcountry save code. It should start with BC1.");
    let bytes;
    try { bytes = unb64(m[2]); } catch (e) { throw new Error('The code is damaged. Copy the whole thing and try again.'); }
    if (m[1] === '1') {
      if (typeof DecompressionStream !== 'function') throw new Error("This browser can't open packed codes. Use the save file instead.");
      try { bytes = await pipe(bytes, new DecompressionStream('gzip')); } catch (e) { throw new Error('The code is cut short. Copy the whole thing and try again.'); }
    }
    try { obj = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { throw new Error('The code is damaged. Copy the whole thing and try again.'); }
  }
  if (!obj || typeof obj !== 'object' || !(obj.v >= 1 && obj.v <= 4) || typeof obj.day !== 'number') throw new Error("That isn't a Backcountry save.");
  return obj;
}

// Hand a file to the user: the share sheet where there is one (iPhone Home Screen apps can't download), else a download.
export async function shareFile(name, text) {
  const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Backcountry save' }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); return 'downloaded';
  } catch (e) { return 'failed'; }
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; }
}
