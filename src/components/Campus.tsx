// The campus border, traced from the EAMS live map screenshot.
const NORTH = 'M645 72 1143 402 685 942 578 910 470 916 420 932 178 1046 140 1037 118 1005 152 850 205 700 265 570 320 470 400 338 540 180Z';
const SOUTH = 'M95 1155 370 1000 455 968 535 964 640 987 755 1032 1035 1190 1140 1290 1168 1323 1073 1416 840 1287 695 1240 645 1228 515 1227 370 1243 318 1262 265 1240 102 1250Z';

export default function Campus({ trace }: { trace?: boolean }) {
  return (
    <svg className={`campus${trace ? ' trace' : ''}`} viewBox="80 60 1110 1370" preserveAspectRatio="none" aria-hidden="true">
      {/* Everything but the campus, dimmed when its key is picked. */}
      <path className="outside" d={`M-9000-9000H9000V9000H-9000Z${NORTH}${SOUTH}`} />
      <path className="edge" pathLength="1" d={NORTH} />
      <path className="edge" pathLength="1" d={SOUTH} />
    </svg>
  );
}
