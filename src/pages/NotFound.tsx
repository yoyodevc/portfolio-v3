import Arrow from '../components/Arrow.tsx';
import SeaView from '../components/SeaView.tsx';

export default function NotFound() {
  return (
    <>
      <SeaView shot="missing" over=".cover" />
      <div className="cover lost">
        <h1>There's no page at this address.</h1>
        <div className="say"><p className="btns"><a className="btn sun" href="/"><span>Go to the home page</span> <Arrow /></a></p></div>
      </div>
    </>
  );
}
