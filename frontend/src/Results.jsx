import { useEffect, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import {
  Activity, AlignLeft, ArrowLeft, BarChart3, Braces, CalendarDays, Download, FileText,
  Fingerprint, Layers3, List, LoaderCircle, Network, Quote, ScanLine, Sparkles,
} from 'lucide-react';
import { Bars, WordCloud } from './Charts';
import Linguistics, { DataTable, Entities } from './Linguistics';
import { api, distribution, formatCount, formatDate, Pill, SectionTitle } from './shared';

const STATS = [
  ['words', 'Words', AlignLeft], ['sentences', 'Sentences', List], ['tokens', 'Tokens', Braces],
  ['unique', 'Unique words', Fingerprint], ['entities', 'Entity mentions', ScanLine],
];
const QUESTIONS = [
  ['who', 'Who is involved?'], ['what', 'What happened?'], ['when', 'When did it happen?'],
  ['where', 'Where did it happen?'], ['organizations', 'Which organizations are involved?'],
];

function Sentiment({ sentiment }) {
  const tones = [['pos', 'Positive'], ['neu', 'Neutral'], ['neg', 'Negative']];
  return <div className="sentiment">
    <div className="section-row"><Pill label={sentiment.label}>{sentiment.label}</Pill><strong>{sentiment.compound.toFixed(3)} <small>compound</small></strong></div>
    <div className="sentiment-bar" aria-hidden="true">{tones.map(([key]) => <span key={key} className={key} style={{ flexGrow: sentiment[key] }} />)}</div>
    <ul className="legend">{tones.map(([key, name]) => <li key={key}><i className={key} /><span>{name}</span><strong>{(100 * sentiment[key]).toFixed(1)}%</strong></li>)}</ul>
    <p className="field-note">VADER estimates the tone of the article. The compound score ranges from −1 to +1.</p>
  </div>;
}

function Dashboard({ result, summary, setSummary }) {
  const counts = { ...result.tokenization.counts, entities: result.entities.count };
  const [keywordView, setKeywordView] = useState('chart');
  return <>
    <div className="story-layout">
      <section className="card result-card story-summary">
        <SectionTitle icon={Quote} title="The story at a glance" />
        <div className="summary-options" aria-label="Summary length">{['short', 'medium', 'detailed'].map((length) => <button key={length} type="button" aria-pressed={length === summary} className={length === summary ? 'selected' : ''} onClick={() => setSummary(length)}>{length}</button>)}</div>
        <div className="summary-text" aria-live="polite">{result.summary[summary].map((sentence, index) => <p key={index}>{sentence}</p>)}</div>
        <p className="field-note">Sentences selected from the original article.</p>
      </section>
      <aside className="card result-card story-facts">
        <SectionTitle icon={Network} title="What to know" />
        {QUESTIONS.map(([key, label]) => <details key={key} open={key === 'what'}><summary>{label}</summary><p>{result.information[key]}</p></details>)}
      </aside>
    </div>
    <div className="story-explore">
      <details className="card story-disclosure">
        <summary><FileText size={18} /> Read the original with entity highlights</summary>
        <div className="story-disclosure-body"><Entities result={result} /></div>
      </details>
      <details className="card story-disclosure">
        <summary><Sparkles size={18} /> Explore keywords</summary>
        <div className="story-disclosure-body">
          <div className="summary-options" aria-label="Keyword view">{[['chart', 'Frequency'], ['cloud', 'Word cloud'], ['table', 'Scores']].map(([key, label]) => <button key={key} type="button" aria-pressed={key === keywordView} className={key === keywordView ? 'selected' : ''} onClick={() => setKeywordView(key)}>{label}</button>)}</div>
          {keywordView === 'chart' && <Bars data={result.keywords.map(({text, frequency}) => ({ name: text, value: frequency }))} unit="Frequency" monochrome />}
          {keywordView === 'cloud' && <WordCloud words={result.cloud} />}
          {keywordView === 'table' && <DataTable rows={result.keywords} columns={[
            ['Keyword', (row) => row.text], ['Frequency', (row) => row.frequency], ['Importance', (row) => row.score.toFixed(3)],
          ]} />}
        </div>
      </details>
      <details className="card story-disclosure">
        <summary><Activity size={18} /> Inspect tone and language metrics</summary>
        <div className="story-disclosure-body">
          <div className="story-counts">{STATS.map(([key, name]) => <span key={key}><strong>{formatCount(counts[key])}</strong> {name.toLowerCase()}</span>)}</div>
          <div className="dashboard-grid">
            <section><h3>Sentiment</h3><Sentiment sentiment={result.sentiment} /></section>
            <section><h3>Parts of speech</h3><Bars data={distribution(result.pos.distribution)} unit="Tokens" /></section>
          </div>
        </div>
      </details>
    </div>
  </>;
}

export default function Results({ detailed }) {
  const { id } = useParams();
  const [remote, setRemote] = useState(null);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState('medium');
  const result = remote?.id === id ? remote : null;

  useEffect(() => {
    const controller = new AbortController();
    api('/analyses/' + encodeURIComponent(id), { signal: controller.signal }).then(setRemote).catch((err) => {
      if (err.name !== 'AbortError') setError({ id, message: err.message });
    });
    return () => controller.abort();
  }, [id]);

  if (error?.id === id && !result) return <div className="card result-card"><p className="error" role="alert">{error.message}</p><Link to="/history" className="button secondary"><ArrowLeft size={16} />History</Link></div>;
  if (!result) return <div className="card loading" role="status"><LoaderCircle size={22} className="spin" /> Loading analysis…</div>;

  const base = '/analysis/' + id;
  const exportBase = '/api/analyses/' + encodeURIComponent(id) + '/export/';
  return <>
    <div className="breadcrumbs"><Link to="/"><ArrowLeft size={15} /> New analysis</Link></div>
    <header className="page-heading result-heading editorial-heading">
      <div>
        <div className="result-meta"><Pill label={result.category} title="Rule-based topic classification">{result.category}</Pill><span><CalendarDays size={14} />{formatDate(result.created_at)}</span></div>
        <h1>{result.title}</h1>
        <p>Rule-based classification{result.source && <> · <a href={result.source} target="_blank" rel="noreferrer">View source article</a></>}</p>
      </div>
      <div className="export-actions" aria-label="Download analysis">
        <a className="button secondary" href={exportBase + 'csv'} download>CSV</a>
        <a className="button secondary" href={exportBase + 'json'} download>JSON</a>
        <a className="button primary" href={exportBase + 'pdf?summary=' + summary} download><Download size={17} /> PDF report</a>
      </div>
    </header>
    <nav className="result-nav" aria-label="Analysis views">
      <NavLink to={base} end><BarChart3 size={17} /> Story brief</NavLink>
      <NavLink to={base + '/linguistics'}><Layers3 size={17} /> Detailed NLP</NavLink>
    </nav>
    {detailed ? <Linguistics result={result} /> : <Dashboard key={id} result={result} summary={summary} setSummary={setSummary} />}
  </>;
}
