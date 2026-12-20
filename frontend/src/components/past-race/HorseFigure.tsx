import { coatOf } from "./horseSprite";
import { saddleBg, saddleInk } from "./saddle";
import styles from "./podium.module.css";

/**
 * horseSprite.ts(캔버스)와 같은 2등신 말 캐릭터의 SVG판. 시상식처럼 DOM에 띄울 때 쓴다.
 * pose="cheer"면 뒷발로 서서 앞발을 차올리고 웃는다.
 */
export default function HorseFigure({ no, pose = "stand", width = 160, label }: {
  no: number;
  pose?: "stand" | "cheer";
  width?: number;
  label: string;
}) {
  const [coat, dark] = coatOf(no);
  const cheer = pose === "cheer";
  const hoof = "#2b2220";
  const leg = (x: number, fill: string, cls?: string, y = 12) => (
    <g transform={`translate(${x} ${y})`}>
      <g className={cls}>
        <rect x={-5.5} y={0} width={11} height={34} rx={5.5} fill={fill} />
        <rect x={-5.5} y={26.3} width={11} height={7.7} rx={3.7} fill={hoof} />
      </g>
    </g>
  );

  return (
    <svg role="img" aria-label={label} width={width} height={(width * 140) / 165} viewBox="-75 -90 165 140" overflow="visible">
      <ellipse cx={0} cy={42} rx={48} ry={9} fill="rgba(60,40,20,.18)" />
      <g transform="translate(-42 -8)">
        <path className={cheer ? styles.wag : undefined} d="M0 0 Q -26 3 -24 28" stroke={dark} strokeWidth={11} fill="none" strokeLinecap="round" />
      </g>
      {leg(-24, dark)}
      {leg(-16, coat)}
      {cheer ? leg(24, dark, styles.kick, 8) : leg(22, dark)}
      <ellipse cx={0} cy={0} rx={48} ry={27} fill={coat} />
      <rect x={-20} y={-24} width={36} height={30} rx={6} fill={saddleBg(no)} stroke="rgba(0,0,0,.25)" />
      <text x={-2} y={-8.5} textAnchor="middle" dominantBaseline="middle" fontFamily="'DM Sans', Arial, sans-serif" fontSize={24} fontWeight={900} fill={saddleInk(no)}>{no}</text>
      {cheer ? leg(32, coat, styles.kick2, 8) : leg(30, coat)}
      <path d="M22 -16 Q38 -50 50 -48 L56 -22 Q46 -2 30 5 Z" fill={coat} />
      <path d="M24 -20 Q34 -50 46 -62" stroke={dark} strokeWidth={9} fill="none" strokeLinecap="round" />
      <ellipse cx={58} cy={-50} rx={24} ry={20} transform="rotate(-14.3 58 -50)" fill={coat} />
      <ellipse cx={75} cy={-43} rx={12} ry={10} transform="rotate(-11.5 75 -43)" fill="#f1dcc6" />
      {cheer
        ? <path d="M68 -40 Q 75 -32 82 -40" stroke="#6b4a3a" strokeWidth={2.4} fill="#e9a3a3" strokeLinecap="round" />
        : null}
      <circle cx={80} cy={cheer ? -47 : -45} r={1.8} fill="#6b4a3a" />
      <path d="M50 -64 L56 -83 L64 -65 Z" fill={coat} />
      <path d="M53 -65 L56 -77 L61 -66 Z" fill="#e9a3a3" />
      <ellipse cx={56} cy={-65} rx={8} ry={5} transform="rotate(-34 56 -65)" fill={dark} />
      {cheer
        ? <path d="M57 -52 Q 62 -59 67 -52" stroke="#1f1714" strokeWidth={3} fill="none" strokeLinecap="round" />
        : <>
            <ellipse cx={62} cy={-52} rx={4.5} ry={5.5} fill="#1f1714" />
            <circle cx={63.5} cy={-54.5} r={1.7} fill="#ffffff" />
          </>}
      <ellipse cx={60} cy={-42} rx={cheer ? 6 : 5} ry={cheer ? 3.4 : 3} fill={cheer ? "rgba(240,128,128,.6)" : "rgba(240,128,128,.45)"} />
      {cheer && (
        <g transform="translate(36 -12)">
          <circle r={9} fill="#a78651" />
          <circle r={5} fill="#e8d4ae" />
          <path d="M-5 7 L-8 20 L-2 15 Z M5 7 L8 20 L2 15 Z" fill="#71192b" />
        </g>
      )}
    </svg>
  );
}
