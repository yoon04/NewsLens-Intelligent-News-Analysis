import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown, ChevronDown, FileText, Globe2, Link2,
  LoaderCircle, ScanLine, Sparkles, TextQuote, Trash2, Upload, X,
} from 'lucide-react';
import { api } from './shared';

const MODES = [
  ['text', 'Paste Text', TextQuote],
  ['url', 'Article URL', Link2],
  ['file', 'Upload TXT', Upload],
];
const LIMIT = 50000;

function Hero() {
  return <section className="hero">
    <div className="hero-content">
      <div className="hero-eyebrow"><span /> NATURAL LANGUAGE PROCESSING</div>
      <h1>See what’s inside<br />the <em>news.</em></h1>
      <p>Turn any news article into a clear summary, key insights, and a closer look at the language behind the story.</p>
      <a href="#article-input" className="hero-link">Analyze an article <ArrowDown size={16} /></a>
    </div>
    <div className="hero-art" aria-hidden="true">
      <div className="orb orb-outer" /><div className="orb orb-inner" />
      <span className="art-spark art-spark-top"><Sparkles size={25} /></span>
      <span className="art-spark art-spark-bottom">✦</span>
      <div className="art-shadow" />
      <div className="art-paper">
        <div className="paper-top"><FileText size={16} /><span>NEWS ARTICLE</span><span className="paper-dots">•••</span></div>
        <div className="paper-head">A brighter future<br />for city rooftops.</div>
        <div className="paper-lines"><i /><i /><i /></div>
        <div className="paper-rule" />
        <div className="paper-lines small"><i /><i /></div>
      </div>
      <span className="art-tag tag-location"><Globe2 size={13} /> Singapore <b>GPE</b></span>
      <span className="art-tag tag-keyword"><Sparkles size={13} /> Solar energy</span>
      <span className="art-tag tag-grammar"><ScanLine size={13} /> Noun phrase</span>
    </div>
  </section>;
}

export default function Home() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('text');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState(null);
  const [stopwords, setStopwords] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');

  function clear() {
    setTitle('');
    setText('');
    setUrl('');
    setFile(null);
    setStopwords('');
    setError('');
  }

  async function readFile(selected) {
    if (!selected) return;
    setError('');
    setFile(null);
    if (!/\.txt$/i.test(selected.name) || selected.size > LIMIT * 4 + 3) {
      setError('Choose a TXT file containing up to 50,000 characters.');
      return;
    }
    setReading(true);
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await selected.arrayBuffer());
      if (Array.from(content).length > LIMIT) throw new Error('The TXT file contains more than 50,000 characters.');
      setFile({ name: selected.name, content });
    } catch (err) {
      setError(err instanceof TypeError ? 'Save the TXT file with UTF-8 encoding and try again.' : err.message);
    } finally {
      setReading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    const article = mode === 'url' ? { url } : { text: mode === 'file' ? file?.content ?? '' : text };
    if (!Object.values(article)[0].trim()) {
      setError(mode === 'file' ? 'Choose a text file first.' : mode === 'url' ? 'Enter an article URL.' : 'Paste an article to get started.');
      return;
    }
    setBusy(true);
    try {
      const result = await api('/analyses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...article, title, stopwords: stopwords.split(/[,\s]+/).filter(Boolean) }),
      });
      navigate('/analysis/' + result.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const content = mode === 'file' ? file?.content ?? '' : text;
  return <>
    <Hero />
    <div className="home-grid">
      <section className="card input-card" id="article-input" aria-labelledby="input-heading">
        <div className="section-title">
          <span className="icon-tile cocoa"><FileText size={19} /></span>
          <div><h2 id="input-heading">Article input</h2><p>Choose how you’d like to submit your article.</p></div>
        </div>
        <form onSubmit={submit} aria-busy={busy || reading}>
          <fieldset disabled={busy || reading}>
            <div className="mode-tabs" aria-label="Article input method">
              {MODES.map(([key, label, Icon]) => <button key={key} type="button" aria-pressed={mode === key} className={mode === key ? 'selected' : ''} onClick={() => { setMode(key); setError(''); }}><Icon size={16} />{label}</button>)}
            </div>
            <label className="field-label" htmlFor="article-title">Article title <span>Optional</span></label>
            <input id="article-title" value={title} maxLength={180} onChange={(event) => setTitle(event.target.value)} placeholder="Enter a title for your article" />
            {mode === 'text' && <>
              <label className="field-label" htmlFor="article-text">Article text</label>
              <textarea id="article-text" value={text} onChange={(event) => setText(Array.from(event.target.value).slice(0, LIMIT).join(''))} placeholder="Paste the full text of a news article here…" />
            </>}
            {mode === 'url' && <>
              <label className="field-label" htmlFor="article-url">Article URL</label>
              <input id="article-url" type="url" value={url} maxLength={2048} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/news/article" />
              <p className="field-note">Use a public article link. Publisher sign-in and paywalls may prevent extraction.</p>
            </>}
            {mode === 'file' && <>
              <label className="field-label" htmlFor="article-file">Article file</label>
              <label className="upload-zone" htmlFor="article-file"><Upload size={19} /><strong>{file?.name || 'Choose a TXT file'}</strong><span>UTF-8 text file, up to 50,000 characters</span></label>
              <input className="file-input" id="article-file" type="file" accept=".txt,text/plain" onChange={(event) => { readFile(event.target.files[0]); event.target.value = ''; }} />
              {file && <button type="button" className="quiet-button" onClick={() => setFile(null)}><X size={14} /> Remove file</button>}
            </>}
            {mode !== 'url' && <div className="counter">{Array.from(content).length.toLocaleString()} / 50,000 characters</div>}
            <details className="advanced">
              <summary><ChevronDown size={15} /> Custom stopwords</summary>
              <label className="sr-only" htmlFor="custom-stopwords">Custom stopwords</label>
              <input id="custom-stopwords" value={stopwords} maxLength={5100} onChange={(event) => setStopwords(event.target.value)} placeholder="Separate words with commas or spaces" />
              <p className="field-note">Custom stopwords affect keywords and summary ranking. Negation terms are preserved.</p>
            </details>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              <button className="button primary" type="submit">{busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}{busy ? 'Analyzing article…' : 'Analyze Article'}</button>
              <button className="button secondary" type="button" onClick={clear}><Trash2 size={15} />Clear</button>
            </div>
          </fieldset>
        </form>
      </section>
    </div>
  </>;
}
