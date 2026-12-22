import Arrow from '../components/Arrow.tsx';
import Campus from '../components/Campus.tsx';

export default function NotFound() {
  return (
    <div className="lost">
      <div className="lost-map" aria-hidden="true"><Campus /><i /></div>
      <h1>There's no page at this address.</h1>
      <p><a className="btn primary" href="/"><span>Go to the home page</span> <Arrow /></a></p>
    </div>
  );
}
