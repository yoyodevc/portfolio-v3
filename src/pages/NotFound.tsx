import Arrow from '../components/Arrow.tsx';
import Light from '../components/Light.tsx';

export default function NotFound() {
  return (
    <div className="lost">
      <Light scene="missing" />
      <div className="lost-copy">
        <h1>There's no page at this address.</h1>
        <p><a className="btn primary" href="/"><span>Go to the home page</span> <Arrow /></a></p>
      </div>
    </div>
  );
}
