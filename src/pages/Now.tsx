import Light from '../components/Light.tsx';
import Txt from '../components/Txt.tsx';

// ---- Edit this list. Newest first. Keep each line short. ----
const updated = 'December 2026';
const items: { date: string; text: string }[] = [
  { date: 'December 2026', text: 'Deploying DRRMO EAMS to a live server so the DRRMO can use it, then running the field test with real marshals and volunteers.' },
  { date: 'December 2026', text: 'Finishing the last open DRRMO EAMS items: production setup, clearing out test data, and checking that the live map shows on-duty people.' },
  { date: 'December 2026', text: 'Retaking the DRRMO EAMS screenshots from the live site and adding the demo link to its case study.' },
  { date: 'December 2026', text: 'Filling in the remaining case study details on this portfolio: timelines, years, screenshots and repo links.' },
];

export default function Now() {
  return (
    <div className="now">
      <header>
        <Light scene="now" className="band" />
        <div className="wrap">
          <h1>What I'm working on</h1>
          <p>Updated <Txt text={updated} /></p>
        </div>
      </header>
      <ol className="log wrap">
        {items.map((i) => (
          <li key={i.date + i.text}><h2><Txt text={i.date} /></h2><p><Txt text={i.text} /></p></li>
        ))}
      </ol>
    </div>
  );
}
