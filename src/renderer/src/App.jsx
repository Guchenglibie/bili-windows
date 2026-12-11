import React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, fmt } from './api'
import Player from './components/Player'
import './styles.css'

const Card = ({ v, onOpen }) => (
  <article className="card" onClick={() => onOpen(v.bvid)}>
    <div className="cover"><img loading="lazy" src={v.pic?.replace('http:', 'https:')} alt={v.title} />
      <span className="dur">{v.duration ? Math.floor(v.duration / 60) + ':' + String(v.duration % 60).padStart(2, '0') : ''}</span></div>
    <h3 className="title">{v.title}</h3>
    <div className="meta"><span>👤 {v.owner?.name}</span><span>▶ {fmt(v.stat?.view)} · 💬 {fmt(v.stat?.danmaku)}</span></div>
  </article>
)
const Skeleton = () => <div className="card sk"><div className="cover sk-box" /><div className="sk-line" /><div className="sk-line short" /></div>

export default function App() {
  const [page, setPage] = useState('home') // home | hot | search | detail | mine
  const [videos, setVideos] = useState([])
  const [pn, setPn] = useState(1)
  const [loading, setLoading] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [kw, setKw] = useState('')
  const [suggests, setSuggests] = useState([])
  const [detail, setDetail] = useState(null)
  const [dark, setDark] = useState(false)
  const sentinel = useRef(null)

  const loadPage = useCallback(async (p, reset = false) => {
    if (loading) return
    setLoading(true)
    try {
      const res = await api.popular(p, 20)
      const list = res.data?.list || []
      setVideos((prev) => reset ? list : [...prev, ...list])
      setHasMore(list.length > 0)
      setPn(p)
    } catch { setHasMore(false) } finally { setLoading(false) }
  }, [loading])

  useEffect(() => { loadPage(1, true) }, [])
  useEffect(() => {
    const el = sentinel.current
    if (!el || page !== 'home') return
    const ob = new IntersectionObserver((es) => { if (es[0].isIntersecting && hasMore && !loading) loadPage(pn + 1) }, { rootMargin: '600px' })
    ob.observe(el)
    return () => ob.disconnect()
  }, [page, hasMore, loading, pn, loadPage])

  const onSuggest = async (v) => {
    setKw(v)
    if (!v.trim()) { setSuggests([]); return }
    try { const r = await api.suggest(v); setSuggests((r.result?.tag || []).map((x) => x.value)) } catch { setSuggests([]) }
  }
  const doSearch = async (word, p = 1) => {
    const q = (word ?? kw).trim()
    if (!q) return
    setSuggests([]); setPage('search'); setLoading(true)
    try {
      const r = await api.search(q, p, 20)
      const secs = (d) => { const a = String(d || '0').split(':').map(Number); return a.length === 2 ? a[0] * 60 + a[1] : a[0] }
      const videos = (r.data?.result || []).find((x) => x.result_type === 'video')?.data || []
      setVideos(videos.map((x) => ({ bvid: x.bvid, title: x.title?.replace(/<[^>]+>/g, ''), pic: 'https:' + x.pic, owner: { name: x.author }, stat: { view: x.play, danmaku: x.danmaku }, duration: secs(x.duration) })))
    } catch { setVideos([]) } finally { setLoading(false) }
  }
  const openDetail = async (bvid) => {
    setPage('detail'); setLoading(true)
    try { const r = await api.view(bvid); if (r.code === 0) setDetail(r.data) } finally { setLoading(false) }
  }

  return (
    <div className={dark ? 'app dark' : 'app'}>
      <aside className="sidebar">
        <div className="logo">📺 哔哩<span>轻看</span></div>
        <nav>
          {[['home', '🏠 首页'], ['hot', '🔥 热门'], ['search', '🔍 搜索'], ['mine', '👤 我的']].map(([k, label]) => (
            <button key={k} className={page === k ? 'active' : ''} onClick={() => { setPage(k); if (k === 'home') loadPage(1, true); if (k === 'hot') loadPage(1, true) }}>{label}</button>
          ))}
        </nav>
        <button className="theme-btn" onClick={() => setDark(!dark)}>{dark ? '☀️ 浅色' : '🌙 深色'}</button>
        <div className="side-note">无需登录即可浏览<br />数据来自 Bilibili 公开接口</div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="search-box">
            <input value={kw} placeholder="搜索视频、UP主…" onChange={(e) => onSuggest(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doSearch()} />
            <button onClick={() => doSearch()}>搜索</button>
            {suggests.length > 0 && <ul className="suggest">{suggests.map((s) => <li key={s} onClick={() => { setKw(s); doSearch(s) }}>{s}</li>)}</ul>}
          </div>
        </header>

        {(page === 'home' || page === 'hot') && <>
          <h2 className="section-title">{page === 'hot' ? '🔥 热门视频' : '推荐视频'}</h2>
          <div className="grid">{videos.map((v) => <Card key={v.bvid + v.title} v={v} onOpen={openDetail} />)}
            {loading && Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} />)}</div>
          <div ref={sentinel} className="sentinel">{!hasMore ? '— 没有更多了 —' : loading ? '加载中…' : ''}</div>
        </>}

        {page === 'search' && <>
          <h2 className="section-title">搜索 “{kw}”</h2>
          <div className="grid">{videos.map((v) => <Card key={v.bvid} v={v} onOpen={openDetail} />)}</div>
          {!loading && videos.length === 0 && <p className="empty">没有找到相关视频</p>}
        </>}

        {page === 'detail' && detail && <>
          <button className="back" onClick={() => setPage('home')}>← 返回</button>
          <Player bvid={detail.bvid} cid={detail.cid} duration={detail.duration} />
          <h2 className="v-title">{detail.title}</h2>
          <div className="v-meta"><span>👤 {detail.owner?.name}</span><span>▶ {fmt(detail.stat?.view)}</span><span>💬 {fmt(detail.stat?.danmaku)}</span><span>👍 {fmt(detail.stat?.like)}</span><span>⭐ {fmt(detail.stat?.favorite)}</span></div>
          <p className="v-desc">{detail.desc}</p>
        </>}

        {page === 'mine' && <div className="mine"><h2>我的</h2><p>登录功能尚未接入（需要扫码登录 + Cookie 持久化）。<br />当前为游客模式：可以浏览热门、搜索和看视频。</p></div>}
      </main>
    </div>
  )
}
