import { BookOpen, Braces, Filter, Layers3, ScanLine, Tags } from 'lucide-react';

export const MODULES = [
  { key: 'morphology', name: 'Morphological Analysis', short: 'Morphology', icon: ScanLine, color: 'cocoa', description: 'Explore the base forms, stems, and grammatical features of words.' },
  { key: 'tokenization', name: 'Tokenization', short: 'Tokenization', icon: Braces, color: 'blue', description: 'Break the article into words, punctuation, and sentences.' },
  { key: 'pos', name: 'Part-of-Speech Tagging', short: 'POS Tagging', icon: Tags, color: 'rose', description: 'Identify the grammatical role of each token in context.' },
  { key: 'stopwords', name: 'Stopword Removal', short: 'Stopwords', icon: Filter, color: 'green', description: 'Remove common terms while preserving meaningful negation.' },
  { key: 'chunks', name: 'Chunking', short: 'Chunking', icon: Layers3, color: 'amber', description: 'Group words into noun, verb, and prepositional phrases.' },
  { key: 'entities', name: 'Named Entity Recognition', short: 'Named Entities', icon: BookOpen, color: 'cocoa', description: 'Identify people, organizations, locations, dates, and more.' },
];

export const COLORS = ['#7354e8', '#267c77', '#b75980', '#436fc4', '#ab7129', '#8c5dc8', '#b35c3e', '#566685'];
export const POS = {
  ADJ: 'Adjective', ADP: 'Preposition', ADV: 'Adverb', AUX: 'Auxiliary', CCONJ: 'Coordinating conjunction',
  DET: 'Determiner', INTJ: 'Interjection', NOUN: 'Noun', NUM: 'Number', PART: 'Particle', PRON: 'Pronoun',
  PROPN: 'Proper noun', PUNCT: 'Punctuation', SCONJ: 'Subordinating conjunction', SYM: 'Symbol', VERB: 'Verb', X: 'Other',
};
export const ENTITIES = {
  PERSON: 'Person', ORG: 'Organization', GPE: 'Country, city or state', LOC: 'Location', DATE: 'Date',
  TIME: 'Time', MONEY: 'Money', PERCENT: 'Percentage', EVENT: 'Event', PRODUCT: 'Product', NORP: 'National, religious or political group',
  CARDINAL: 'Number', FAC: 'Facility', LANGUAGE: 'Language', LAW: 'Law', ORDINAL: 'Ordinal', QUANTITY: 'Quantity', WORK_OF_ART: 'Work of art',
};
const TAG_COLORS = [
  '#7354d9', '#247977', '#ab4973', '#3f68bc', '#96601c', '#874aa4',
  '#ad5439', '#4d6386', '#568141', '#963f54', '#626031', '#456f9c',
  '#8b587f', '#367851', '#aa535e', '#6e56ac', '#996038', '#477d8c',
];
export const formatCount = (count) => new Intl.NumberFormat().format(count);
export const formatDate = (value) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
export const distribution = (values) => Object.entries(values).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

export function colorFor(label) {
  const labels = Object.hasOwn(POS, label) ? Object.keys(POS) : Object.keys(ENTITIES);
  const tagIndex = labels.indexOf(label);
  if (tagIndex >= 0) return TAG_COLORS[tagIndex];
  const phraseIndex = ['Noun phrase', 'Verb phrase', 'Prepositional phrase'].indexOf(label);
  if (phraseIndex >= 0) return COLORS[phraseIndex];
  const index = Array.from(label).reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 0) >>> 0;
  return COLORS[index % COLORS.length];
}

export async function api(path, options) {
  const response = await fetch('/api' + path, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'The analysis service could not be reached. Please try again.');
  }
  return response.status === 204 ? null : response.json();
}

export function Pill({ children, label = '', title }) {
  return <span className="pill" style={label ? { '--pill': colorFor(label) } : undefined} title={title}>{children}</span>;
}

export function SectionTitle({ icon: Icon, title, children }) {
  return <div className="section-title">
    {Icon && <span className="icon-tile cocoa"><Icon size={18} /></span>}
    <div><h2>{title}</h2>{children && <p>{children}</p>}</div>
  </div>;
}
