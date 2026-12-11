// All Bilibili calls go through the main process (proper Referer/UA headers).
// Renderer fallback: direct fetch (works in dev browser, may hit CORS in prod).
const call = async (url) => {
  if (typeof window !== "undefined" && window.bili) {
    const r = await window.bili.fetch(url)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return JSON.parse(r.text)
  }
  const res = await fetch(url, { headers: { Referer: 'https://www.bilibili.com', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' } })
  return res.json()
}
const fmt = (n) => (n >= 10000 ? (n / 10000).toFixed(1) + '万' : String(n ?? 0))

export const api = {
  popular: (pn = 1, ps = 20) =>
    call(`https://api.bilibili.com/x/web-interface/popular?pn=${pn}&ps=${ps}`),
  // api.bilibili.com suggest returns an anti-bot HTML page; use s.search host instead.
  suggest: (kw) =>
    call(`https://s.search.bilibili.com/main/suggest?func=suggest&suggest_type=accurate&sub_type=tag&main_ver=v1&term=${encodeURIComponent(kw)}`),
  // search/type is anti-bot blocked from datacenter IPs; all/v2 works.
  search: (kw, pn = 1, ps = 20) =>
    call(`https://api.bilibili.com/x/web-interface/search/all/v2?keyword=${encodeURIComponent(kw)}&page=${pn}&pagesize=${ps}`),
  view: (bvid) => call(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`),
  playurl: (bvid, cid, qn = 80) =>
    call(`https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&qn=${qn}&fnval=16&fourk=1`),
  playurlMp4: (bvid, cid, qn = 80) =>
    call(`https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&qn=${qn}&fnval=1`),
  // Danmaku segment (protobuf). Minimal varint decoder, no dependency.
  danmaku: async (oid, segment = 1) => {
    const url = `https://api.bilibili.com/x/v2/dm/web/seg.so?type=1&oid=${oid}&segment_index=${segment}`
    let bytes
    if (typeof window !== "undefined" && window.bili) {
      const r = await window.bili.fetchBinary(url)
      if (!r.ok) return []
      bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0))
    } else {
      const res = await fetch(url, { headers: { Referer: 'https://www.bilibili.com', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' } })
      bytes = new Uint8Array(await res.arrayBuffer())
    }
    return parseDmSeg(bytes)
  }
}

function readVarint(b, p) {
  let v = 0, shift = 0
  while (p < b.length) {
    const byte = b[p++]
    v |= (byte & 0x7f) << shift
    if (!(byte & 0x80)) break
    shift += 7
  }
  return [v, p]
}
function parseDmSeg(b) {
  const out = []
  let p = 0
  while (p < b.length) {
    const [tag, p1] = readVarint(b, p); p = p1
    const field = tag >> 3, wire = tag & 7
    if (wire === 2) {
      const [len, p2] = readVarint(b, p); p = p2
      const end = p + len
      if (field === 1) { const d = parseElem(b.slice(p, end)); if (d.content) out.push(d) }
      p = end
    } else if (wire === 0) { const [, p2] = readVarint(b, p); p = p2 }
    else if (wire === 5) p += 4
    else if (wire === 1) p += 8
    else break
  }
  return out
}
function parseElem(b) {
  const d = { progress: 0, mode: 1, color: 0xffffff, content: '' }
  let p = 0
  while (p < b.length) {
    const [tag, p1] = readVarint(b, p); p = p1
    const field = tag >> 3, wire = tag & 7
    if (wire === 2) {
      const [len, p2] = readVarint(b, p); p = p2
      const s = new TextDecoder().decode(b.slice(p2, p2 + len))
      if (field === 7) d.content = s
      p = p2 + len
    } else if (wire === 0) {
      const [v, p2] = readVarint(b, p); p = p2
      if (field === 2) d.progress = v
      if (field === 3) d.mode = v
      if (field === 5) d.color = v
    } else if (wire === 5) p += 4
    else if (wire === 1) p += 8
    else break
  }
  return d
}
export { fmt }
