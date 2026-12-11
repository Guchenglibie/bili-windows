import React from 'react'
import { useEffect, useRef, useState } from 'react'
import dashjs from 'dashjs'
import { api } from '../api'

// Build a minimal MPD from Bilibili playurl dash data so dash.js can play
// video+audio together (MSE). Falls back to progressive mp4 if DASH fails.
function buildMpd(dash, duration) {
  const v = dash.video?.[0], a = dash.audio?.[0]
  if (!v) return null
  const seg = (s) => {
    const [initStart, initEnd] = (s.SegmentBase?.Initialization || '0-0').split('-')
    const [idxStart, idxEnd] = (s.SegmentBase?.indexRange || '0-0').split('-')
    return `<SegmentBase indexRange="${idxStart}-${idxEnd}"><Initialization range="${initStart}-${initEnd}"/></SegmentBase><BaseURL>${s.baseUrl.replace(/&/g, '&amp;')}</BaseURL>`
  }
  const videoAdapt = `<AdaptationSet mimeType="video/mp4" contentType="video"><Representation id="v" bandwidth="${v.bandwidth}" width="${v.width}" height="${v.height}" codecs="${v.codecs}">${seg(v)}</Representation></AdaptationSet>`
  const audioAdapt = a ? `<AdaptationSet mimeType="audio/mp4" contentType="audio"><Representation id="a" bandwidth="${a.bandwidth}" codecs="${a.codecs}">${seg(a)}</Representation></AdaptationSet>` : ''
  return `<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT${duration}S" minBufferTime="PT1.5S"><Period>${videoAdapt}${audioAdapt}</Period></MPD>`
}

export default function Player({ bvid, cid, duration }) {
  const videoRef = useRef(null)
  const danmuRef = useRef(null)
  const [status, setStatus] = useState('加载中…')
  const [danmuOn, setDanmuOn] = useState(true)
  const [quality, setQuality] = useState(80)

  useEffect(() => {
    let player, cancelled = false, timer
    const load = async () => {
      try {
        const res = await api.playurl(bvid, cid, quality)
        if (cancelled || res.code !== 0 || !res.data?.dash) throw new Error('playurl 失败')
        const mpd = buildMpd(res.data.dash, res.data.timelength / 1000)
        const video = videoRef.current
        if (mpd) {
          player = dashjs.MediaPlayer().create()
          player.initialize(video, 'data:application/dash+xml;charset=utf-8,' + encodeURIComponent(mpd), true)
          setStatus('')
        } else throw new Error('无 DASH 数据')
      } catch (e) {
        // fallback: progressive mp4
        try {
          const r2 = await api.playurlMp4(bvid, cid, quality)
          const url = r2.data?.durl?.[0]?.url
          if (url) { videoRef.current.src = url; videoRef.current.play().catch(() => {}); setStatus('') }
          else setStatus('播放失败：该视频暂不支持播放')
        } catch { setStatus('播放失败：该视频暂不支持播放') }
      }
    }
    load()
    // danmaku: fetch first 6 segments (6 min) and scroll them in a loop
    const spawn = (text, color) => {
      const el = document.createElement('div')
      el.className = 'danmu-item'
      el.textContent = text
      el.style.color = '#' + (color || 0xffffff).toString(16).padStart(6, '0')
      el.style.top = (Math.random() * 70 + 2) + '%'
      el.style.animationDuration = (6 + Math.random() * 5) + 's'
      danmuRef.current?.appendChild(el)
      el.addEventListener('animationend', () => el.remove())
    }
    api.danmaku(cid, 1).then((list) => {
      if (cancelled || !list.length) return
      let i = 0
      timer = setInterval(() => {
        if (!danmuOn || !videoRef.current || videoRef.current.paused) return
        for (let k = 0; k < 3; k++) spawn(list[i++ % list.length].content, list[i % list.length].color)
      }, 1200)
    }).catch(() => {})
    return () => { cancelled = true; clearInterval(timer); player?.destroy() }
  }, [bvid, cid, quality])

  return (
    <div className="player-wrap">
      <video ref={videoRef} controls playsInline className="player" />
      <div ref={danmuRef} className="danmu-layer" style={{ display: danmuOn ? 'block' : 'none' }} />
      {status && <div className="player-status">{status}</div>}
      <div className="player-bar">
        <button onClick={() => setDanmuOn(!danmuOn)}>{danmuOn ? '弹幕开' : '弹幕关'}</button>
        <select value={quality} onChange={(e) => setQuality(Number(e.target.value))}>
          <option value={116}>1080P60</option>
          <option value={80}>1080P</option>
          <option value={64}>720P</option>
          <option value={32}>480P</option>
          <option value={16}>360P</option>
        </select>
      </div>
    </div>
  )
}
