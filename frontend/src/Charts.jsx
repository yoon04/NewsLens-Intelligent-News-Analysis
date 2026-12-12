import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { colorFor } from './shared';

export function Bars({ data, unit = 'Count', monochrome = false }) {
  if (!data.length) return <p className="empty-inline">No results to chart.</p>;
  return <div className="chart" style={{ height: Math.max(160, data.length * 27 + 28) }} role="img" aria-label={data.map(({name, value}) => name + ' ' + value).join(', ')}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 3, right: 15, bottom: 0, left: 4 }}>
        <CartesianGrid stroke="#eaded4" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={{ fill: '#695548', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" width={87} tick={{ fill: '#5d463a', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
        <Tooltip cursor={{ fill: '#f7ece1' }} formatter={(value) => [value, unit]} />
        <Bar dataKey="value" radius={[0, 5, 5, 0]} maxBarSize={15} isAnimationActive={false}>
          {data.map(({ name }) => <Cell key={name} fill={monochrome ? '#a16b4b' : colorFor(name)} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export function Donut({ data }) {
  if (!data.length) return <p className="empty-inline">No named entities were identified.</p>;
  return <div className="donut-layout">
    <div className="donut" role="img" aria-label={data.map(({name, value}) => name + ' ' + value).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="56%" outerRadius="88%" paddingAngle={data.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
            {data.map(({ name }) => <Cell key={name} fill={colorFor(name)} />)}
          </Pie>
          <Tooltip formatter={(value) => [value, 'Mentions']} />
        </PieChart>
      </ResponsiveContainer>
    </div>
    <ul className="legend">{data.map(({name, value}) => <li key={name}><i style={{ background: colorFor(name) }} /><span>{name}</span><strong>{value}</strong></li>)}</ul>
  </div>;
}

export function WordCloud({ words }) {
  return words.length ? <div className="word-cloud" aria-label="Word cloud">
    {words.map(({text, frequency, score}) => <span key={text} title={`${text} · ${frequency} occurrences · importance ${score.toFixed(3)}`} style={{ color: colorFor(text), fontSize: `${.86 + Math.sqrt(score) * 1.45}rem` }}>{text}</span>)}
  </div> : <p className="empty-inline">No keywords remained after filtering.</p>;
}
