import { useState } from 'react';
import { ArrowLeft, ArrowRight, Info } from 'lucide-react';
import { Bars, Donut } from './Charts';
import { colorFor, distribution, ENTITIES, formatCount, MODULES, Pill, POS, SectionTitle } from './shared';

const PAGE_SIZE = 50;
const featureNames = { Number: { Plur: 'Plural', Sing: 'Singular' }, Tense: { Past: 'Past tense', Pres: 'Present tense' }, VerbForm: { Part: 'Participle', Ger: 'Gerund', Fin: 'Finite', Inf: 'Infinitive' } };
const posPill = (tag) => <Pill label={tag} title={POS[tag] || tag}>{POS[tag] || tag}</Pill>;
const occurrenceRows = (counts) => distribution(counts);

export function DataTable({ columns, rows, empty = 'No results for this article.' }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  return rows.length ? <>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Analysis results table">
      <table><thead><tr>{columns.map(([name]) => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>{rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((row, index) =>
          <tr key={current * PAGE_SIZE + index}>{columns.map(([name, render]) => <td key={name}>{render(row)}</td>)}</tr>)}</tbody>
      </table>
    </div>
    {pages > 1 && <div className="pagination">
      <span>Page {current + 1} of {pages} · {formatCount(rows.length)} rows</span>
      <button type="button" className="button secondary compact" aria-label="Previous page" disabled={!current} onClick={() => setPage(current - 1)}><ArrowLeft size={16} /></button>
      <button type="button" className="button secondary compact" aria-label="Next page" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}><ArrowRight size={16} /></button>
    </div>}
  </> : <p className="empty-inline">{empty}</p>;
}

export function AnnotatedArticle({ text, spans }) {
  const codepoints = Array.from(text);
  const pieces = [];
  let position = 0;
  for (const span of spans) {
    if (span.start < position) continue;
    pieces.push(codepoints.slice(position, span.start).join(''));
    pieces.push(<mark key={span.start} className="annotation" style={{ '--pill': span.color }} title={span.label}>
      {codepoints.slice(span.start, span.end).join('')}<sup>{span.type}</sup>
    </mark>);
    position = span.end;
  }
  pieces.push(codepoints.slice(position).join(''));
  return <div className="article-text">{pieces}</div>;
}

function Tokens({ result }) {
  const [view, setView] = useState('all');
  const [visible, setVisible] = useState(150);
  const { counts, sentences, tokens } = result.tokenization;
  const selected = view === 'words' ? tokens.filter((token) => token.word) : tokens;
  return <>
    <div className="mini-stats">{Object.entries(counts).map(([key, value]) => <div key={key}><strong>{formatCount(value)}</strong><span>{key === 'unique' ? 'Unique words' : key}</span></div>)}</div>
    <h3>Sentence tokens</h3>
    <DataTable rows={sentences} columns={[[ 'Sentence', (row) => row.text ], [ 'Start offset', (row) => row.start ]]} />
    <div className="section-row"><h3>Individual tokens</h3><label className="inline-control">Show <select value={view} onChange={(event) => { setView(event.target.value); setVisible(150); }}><option value="all">All tokens</option><option value="words">Word tokens</option></select></label></div>
    <div className="badges">{selected.slice(0, visible).map((token) => <Pill key={token.start} label={token.pos} title={POS[token.pos] || token.pos}>{token.text}</Pill>)}</div>
    {visible < selected.length && <button className="button secondary show-more" type="button" onClick={() => setVisible(visible + 150)}>Show more tokens</button>}
  </>;
}

function Morphology({ result }) {
  const [category, setCategory] = useState('');
  const categories = [...new Set(result.morphology.map((row) => row.pos))]
    .sort((first, second) => (POS[first] || first).localeCompare(POS[second] || second));
  const rows = category ? result.morphology.filter((row) => row.pos === category) : result.morphology;

  return <>
    <p className="method-note"><Info size={16} /> The lemma is the dictionary base form. The Snowball stem comes from suffix rules and can be a nonword. Morphological features describe grammar in context.</p>
    <div className="section-row morphology-filter">
      <label className="inline-control">Part of speech
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categories.map((tag) => <option key={tag} value={tag}>{POS[tag] || tag}</option>)}
        </select>
      </label>
      <span className="field-note" role="status">{formatCount(rows.length)} of {formatCount(result.morphology.length)} words</span>
    </div>
    <DataTable key={category} rows={rows} columns={[
      ['Original word', (row) => row.text], ['Lemma', (row) => row.lemma], ['Stem', (row) => row.stem], ['POS', (row) => posPill(row.pos)],
      ['Morphological features', (row) => Object.entries(row.features).map(([key, value]) => featureNames[key]?.[value] || `${key}=${value}`).join(' · ') || '—'],
    ]} />
  </>;
}

function PartsOfSpeech({ result }) {
  return <>
    <Bars data={distribution(result.pos.distribution)} unit="Tokens" />
    <DataTable rows={result.pos.rows} columns={[
      ['Token', (row) => row.text], ['Grammatical category', (row) => posPill(row.pos)], ['Fine-grained tag', (row) => row.tag],
    ]} />
  </>;
}

function Stopwords({ result }) {
  const { count, percentage, filtered, removed, remaining } = result.stopwords;
  const columns = [['Term', (row) => row.name], ['Occurrences', (row) => row.value]];
  return <>
    <div className="mini-stats"><div><strong>{formatCount(count)}</strong><span>Stopwords removed</span></div><div><strong>{percentage}%</strong><span>Of eligible terms</span></div></div>
    <p className="method-note"><Info size={16} /> Negation terms are retained. {result.custom_stopwords.length > 0 && `Custom stopwords: ${result.custom_stopwords.join(', ')}.`}</p>
    <div className="two-col stopword-reading">
      <div>
        <h3 id="stopwords-original">Original article</h3>
        <div className="article-text" tabIndex={0} role="region" aria-labelledby="stopwords-original">{result.text}</div>
      </div>
      <div>
        <h3 id="stopwords-filtered">Filtered text</h3>
        <div className="article-text" tabIndex={0} role="region" aria-labelledby="stopwords-filtered">{filtered || 'No terms remained.'}</div>
      </div>
    </div>
    <div className="two-col stopword-lists">
      <details className="card story-disclosure">
        <summary>Removed stopwords</summary>
        <div className="story-disclosure-body"><DataTable rows={occurrenceRows(removed)} columns={columns} /></div>
      </details>
      <details className="card story-disclosure">
        <summary>Remaining words</summary>
        <div className="story-disclosure-body"><DataTable rows={occurrenceRows(remaining)} columns={columns} /></div>
      </details>
    </div>
  </>;
}

function Chunks({ result }) {
  const [type, setType] = useState('all');
  const phrases = type === 'all' ? result.chunks : result.chunks.filter((item) => item.type === type);
  return <>
    <div className="section-row"><h3>Extracted phrases</h3><label className="inline-control">Phrase type <select value={type} onChange={(event) => setType(event.target.value)}><option value="all">All types</option>{['Noun phrase', 'Verb phrase', 'Prepositional phrase'].map((name) => <option key={name}>{name}</option>)}</select></label></div>
    <DataTable key={type} rows={phrases} columns={[
      ['Phrase', (row) => row.text], ['Phrase type', (row) => <Pill label={row.type}>{row.type}</Pill>],
      ['Start offset', (row) => row.start],
    ]} />
  </>;
}

export function Entities({ result }) {
  const [type, setType] = useState('all');
  const { distribution: counts, spans } = result.entities;
  const categoryOptions = Object.keys(counts).sort();
  const selectedSpans = type === 'all' ? spans : spans.filter((entity) => entity.type === type);
  return <>
    <div className="section-row"><h3>Entities in the article</h3><label className="inline-control">Category <select value={type} onChange={(event) => setType(event.target.value)}><option value="all">All categories</option>{categoryOptions.map((name) => <option key={name} value={name}>{ENTITIES[name] || name}</option>)}</select></label></div>
    <AnnotatedArticle text={result.text} spans={selectedSpans.map((span) => ({ ...span, label: ENTITIES[span.type] || span.type, color: colorFor(span.type) }))} />
    <h3>Entity distribution</h3>
    <Donut data={distribution(type === 'all' ? counts : { [type]: counts[type] })} />
  </>;
}

const VIEWS = { morphology: Morphology, tokenization: Tokens, pos: PartsOfSpeech, stopwords: Stopwords, chunks: Chunks, entities: Entities };

export default function Linguistics({ result }) {
  const [active, setActive] = useState(0);
  const module = MODULES[active];
  const View = VIEWS[module.key];
  function changeTab(event) {
    const moves = { ArrowRight: (active + 1) % MODULES.length, ArrowLeft: (active + MODULES.length - 1) % MODULES.length, Home: 0, End: MODULES.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setActive(moves[event.key]);
    document.getElementById('tab-' + MODULES[moves[event.key]].key).focus();
  }
  return <>
    <div className="analysis-tabs" role="tablist" aria-label="NLP modules" onKeyDown={changeTab}>
      {MODULES.map(({key, short, description, icon: Icon}, index) => <button key={key} id={'tab-' + key} role="tab" tabIndex={index === active ? 0 : -1} aria-selected={index === active} aria-controls="linguistic-panel" title={description} onClick={() => setActive(index)}><Icon size={16} />{short}</button>)}
    </div>
    <section id="linguistic-panel" role="tabpanel" aria-labelledby={'tab-' + module.key} tabIndex={0} className="card result-card">
      <SectionTitle title={module.name} icon={module.icon}>{module.description}</SectionTitle>
      <View key={module.key} result={result} />
    </section>
  </>;
}
