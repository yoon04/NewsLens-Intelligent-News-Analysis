import React, { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowRight, Clock3, FilePlus2, History, House, Info, LoaderCircle, ScanText, Trash2 } from 'lucide-react';
import Home from './Home';
import { api, formatCount, formatDate, MODULES } from './shared';
import './styles.css';

const Results = lazy(() => import('./Results'));

function HistoryPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const categories = [...new Set(items?.map((item) => item.category))].sort();
  const matches = items?.filter((item) =>
    (!category || item.category === category) && item.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    const controller = new AbortController();
    api('/analyses', { signal: controller.signal }).then(setItems).catch((err) => {
      if (err.name !== 'AbortError') setError(err.message);
    });
    return () => controller.abort();
  }, []);
  async function remove() {
    setDeleting(true);
    setError('');
    try {
      await api('/analyses/' + pending.id, { method: 'DELETE' });
      setItems((current) => current.filter((item) => item.id !== pending.id));
      setPending(null);
      if (items.filter((item) => item.id !== pending.id).every((item) => item.category !== category)) setCategory('');
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }
  return <>
    <header className="page-heading editorial-heading archive-heading">
      <div><h1>Story archive</h1><p>Browse and reopen your saved analyses.</p></div>
      <Link to="/" className="button primary"><FilePlus2 size={16} /> New analysis</Link>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    {!items && !error && <div className="card loading" role="status"><LoaderCircle size={20} className="spin" /> Loading history…</div>}
    {items?.length === 0 && <div className="card empty-state"><span className="icon-tile cocoa"><Clock3 size={22} /></span><h2>No analyses yet</h2><p>Analyze an article and its results will appear here.</p><Link to="/" className="button primary"><FilePlus2 size={16} />New analysis</Link></div>}
    <div id="archive-confirm" tabIndex={-1}>{pending && <section className="card delete-confirm" aria-label="Delete confirmation">
      <p>Delete the saved analysis for <strong>{pending.title}</strong>?</p>
      <div className="form-actions"><button className="button secondary" disabled={deleting} onClick={() => setPending(null)}>Cancel</button><button className="button danger" disabled={deleting} onClick={remove}>{deleting ? 'Deleting…' : 'Delete analysis'}</button></div>
    </section>}</div>
    {items?.length > 0 && <>
      <div className="archive-tools">
        <label>Search by title<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved stories" /></label>
        <label>Topic<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All topics</option>{categories.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
        <span role="status">{formatCount(matches.length)} {matches.length === 1 ? 'story' : 'stories'}</span>
      </div>
      {matches.length ? <div className="archive-grid">{matches.map((item) => <article className="card archive-story" key={item.id}>
        <div><span className="archive-topic">{item.category}</span><h2><Link to={'/analysis/' + item.id}>{item.title}</Link></h2><p>{formatDate(item.created_at)} ? {formatCount(item.words)} words</p></div>
        <div className="archive-actions">
          <Link className="button secondary" to={'/analysis/' + item.id}>Read analysis <ArrowRight size={16} /></Link>
          <button className="button secondary compact delete-button" type="button" disabled={deleting} aria-label={'Delete ' + item.title} onClick={() => { setPending(item); document.getElementById('archive-confirm').focus(); }}><Trash2 size={16} /></button>
        </div>
      </article>)}</div> : <p className="card empty-state">No saved stories match your search.</p>}
    </>}
  </>;
}

function About() {
  return <>
    <header className="page-heading"><h1>About NewsLens</h1><p>An intelligent news analysis system for exploring English-language articles.</p></header>
    <div className="about-grid">
      <section className="card result-card"><h2>Project objectives</h2><p>NewsLens helps students, researchers, journalists, and readers navigate long articles, identify important terms, and inspect how NLP techniques handle real text.</p><h2>System architecture</h2><p>The React interface sends text or a public URL to a Flask REST API. Trafilatura extracts article bodies, then one spaCy document feeds the linguistic and information extraction modules. A filtered branch feeds keyword and sentence ranking. SQLite stores the analysis and its source text for history and exports.</p></section>
      <section className="card result-card"><h2>Methods and technology</h2><ul className="about-list">
        <li>spaCy’s English model provides tokenization, POS, morphology, dependency parsing, and NER.</li>
        <li>NLTK Snowball supplies stems. Phrase chunking combines dependency noun chunks and spaCy POS patterns.</li>
        <li>Term frequency ranks keyword lemmas. Sentence TF-IDF ranks extractive summaries.</li>
        <li>Vocabulary rules classify topics. VADER estimates sentiment. Recharts displays distributions, and ReportLab generates PDF reports.</li>
      </ul></section>
      <section className="card result-card span-wide"><h2>System limitations</h2><ul className="about-list">
        <li>Short articles and unusual language can reduce tagging, phrase extraction, and entity recognition accuracy.</li>
        <li>Extractive summaries can omit context. Information extraction uses the first sentence with a recognized verbal subject and can miss facts stated elsewhere.</li>
        <li>Mixed-topic articles can appear as Uncategorized. Vocabulary rules do not produce confidence estimates.</li>
        <li>Sentiment measures expressed tone. Factual accuracy and political bias require separate evaluation.</li>
        <li>Paywalls, scripts, and publisher restrictions can prevent article extraction.</li>
        <li>History is tied to the current browser cookie. Keep a downloaded copy of results you need to retain.</li>
      </ul></section>
    </div>
    <section className="module-overview"><div className="module-heading"><h2>The six core techniques</h2></div><div className="module-grid">{MODULES.map(({key, name, color, icon: Icon, description}) => <article key={key} className="card module-card"><span className={'icon-tile ' + color}><Icon size={19} /></span><h3>{name}</h3><p>{description}</p></article>)}</div></section>
  </>;
}

function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar"><div className="topbar-inner">
      <Link className="brand" to="/" aria-label="NewsLens home"><span className="brand-icon"><ScanText size={21} strokeWidth={2.2} /></span><span>News<span>Lens</span><small>INTELLIGENT NEWS ANALYSIS</small></span></Link>
      <nav className="top-nav" aria-label="Main navigation">
        <NavLink to="/" end><House size={16} /> Analyze</NavLink>
        <NavLink to="/history"><History size={16} /> History</NavLink>
        <NavLink to="/about"><Info size={16} /> About</NavLink>
      </nav>
    </div></header>
    <main id="main-content" className="container">
      <Suspense fallback={<div className="card loading" role="status"><LoaderCircle size={20} className="spin" /> Loading page…</div>}><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/about" element={<About />} />
        <Route path="/analysis/:id" element={<Results detailed={false} />} />
        <Route path="/analysis/:id/linguistics" element={<Results detailed />} />
        <Route path="*" element={<div className="card empty-state"><h1>Page unavailable</h1><Link to="/" className="button primary">Start an analysis</Link></div>} />
      </Routes></Suspense>
    </main>
    <footer className="site-footer"><div><Link className="footer-brand" to="/"><ScanText size={16} /> NewsLens</Link><span>Intelligent News Analysis System</span><Link to="/about">About the project <ArrowRight size={14} /></Link></div></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
