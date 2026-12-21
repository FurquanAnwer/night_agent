import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reports, RUNS } from '../lib/store.mjs';
export const dynamic = 'force-dynamic';
function recentEvents() {
  const path = join(RUNS, 'events.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').trim().split('\n').slice(-15).reverse().flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
}
export default function Home() {
  const items = reports();
  const events = recentEvents();
  return <main className="shell">
    <header><div className="mark">MA<span> / </span>CI</div><div className="headerRight"><span className="liveDot"/> NIGHT SHIFT CONTROL ROOM</div></header>
    <section className="hero"><div><div className="eyebrow">AUTONOMOUS BUILD INVESTIGATIONS</div><h1>Wake up to answers.<br/><em>Not broken builds.</em></h1><p>Omega watches failed CI runs, saves every step and hands verified findings to the team each morning.</p><div className="heroActions"><a href="#reports">View investigations ↘</a><span>GITHUB ACTIONS <b>→</b> OMEGA <b>→</b> TIRION</span></div></div><div className="metric"><small>INVESTIGATIONS</small><strong>{String(items.length).padStart(2, '0')}</strong><span>{items.length ? 'Reports ready for review' : 'Waiting for the first run'}</span><div className="metricLine"/></div></section>
    <section className="summary"><div><small>01 / OBSERVE</small><h3>Catch the failure</h3><p>Read failed workflow jobs and pull out the lines that explain what broke.</p></div><div><small>02 / INVESTIGATE</small><h3>Find the cause</h3><p>Recognize lockfile mismatches and record evidence. Unknown failures go to a human.</p></div><div><small>03 / HAND OVER</small><h3>Prove the result</h3><p>Prepare a fix with Tirion when enabled; verify with npm and leave a report.</p></div></section>
    <section id="reports" className="section"><div className="sectionTitle"><div><span>YOUR MORNING BRIEF</span><h2>Investigations</h2></div><span className="count">{items.length} TOTAL</span></div>{items.length ? <div className="cards">{items.map(item => <article className="report" key={item.id}><div className="reportTop"><span className="tag">{item.diagnosis.kind.replaceAll('-', ' ').toUpperCase()}</span><time>{new Date(item.finishedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</time></div><h3>{item.diagnosis.summary}</h3><p>{item.repo} · {item.workflow} · #{item.id}</p><div className="evidence">{item.diagnosis.evidence?.slice(0, 3).map((line, i) => <code key={i}>{line}</code>)}</div><div className="reportBottom"><span>FIX: {item.fix.status} · CHECK: {item.verification.status}</span>{item.url?.startsWith('https://github.com/') && <a href={item.url} target="_blank" rel="noreferrer">View CI run ↗</a>}</div></article>)}</div> : <div className="empty"><span>☾</span><h3>The night is quiet.</h3><p>Start the worker with <code>npm run worker -- --demo</code> to create your first report.</p></div>}</section>
    <section className="section activity"><div className="sectionTitle"><div><span>CHECKPOINT TRAIL</span><h2>Activity</h2></div><span className="count">LATEST 15 EVENTS</span></div>{events.length ? <div className="events">{events.map((event, i) => <div className="event" key={i}><time>{new Date(event.at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}</time><b>{event.agent}</b><span>{event.stage}{event.kind ? ` · ${event.kind}` : ''}{event.runId ? ` · run #${event.runId}` : ''}</span></div>)}</div> : <p className="quiet">No events yet. The worker writes a timestamped trail here as it runs.</p>}</section>
    <footer>MORNING AFTER CI <span>Built for the work that happens while you sleep.</span></footer>
  </main>;
}
