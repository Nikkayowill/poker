import { useId } from "react";
import { GLAZES } from "@/lib/stackacres/bakery-hands";
import { BAKE_MS, POUR_MS, type Bake, type BakeryOrder, type Flavour } from "@/lib/stackacres/bakery";

const ink = "#572e29";
const colour: Record<Flavour, string> = {
  Honey: "#ffa422", Berry: "#c8396b", Cocoa: "#824632", Cheddar: "#ffae28", Herbs: "#72a545", Pepper: "#6c4b41",
  Cream: "#fff3cd", Cherry: "#e43947", Chips: "#793d29", Butter: "#ffdd68", Thyme: "#57a958", Tomato: "#f25135",
};

/** A 32-unit stamp, also used on the ingredient jars and order slip. */
function Stamp({ flavour }: { flavour: Flavour }) {
  const fill = colour[flavour];
  const paint = () => {
    switch (flavour) {
      case "Honey": return <><path fill={fill} d="M16 2Q12 9 7 16C-2 34 37 34 25 15Z"/><path stroke="#ffec9c" strokeWidth="3" d="M10 19q-1 3 3 5"/></>;
      case "Cherry":
      case "Berry":
      case "Tomato": return <>
        {flavour === "Berry" && <><circle fill="#724b9c" cx="10" cy="12" r="8"/><circle fill="#5867aa" cx="22" cy="12" r="8"/></>}
        <circle fill={fill} cx="16" cy={flavour === "Berry" ? 20 : 18} r={flavour === "Berry" ? 10 : 12}/>
        <path fill="none" stroke="#ffb8ac" strokeWidth="3" d="M9 19q0-4 4-5"/>
        {flavour === "Tomato" ? <path fill="#7aaf48" d="M16 1l2 6 7 1-6 3 2 5-6-4-6 3 3-5-5-3h7Z"/> :
          <path fill="#80b952" d="M16 11Q17 4 21 2M17 7Q11 0 6 4Q10 10 17 7"/>}
      </>;
      case "Cream": return <><path fill={fill} d="M5 19Q1 14 10 11Q7 7 16 6L15 2Q26 6 23 12Q30 16 26 20C39 32-6 32 5 19Z"/><path stroke="#d79c60" fill="none" d="M6 19q9 4 18-3M11 11q4 3 11 0"/></>;
      case "Thyme":
      case "Herbs": return <><path fill={fill} d="M15 20Q-1 19 3 5Q17 6 15 20ZM16 21Q13 5 28 4Q31 19 16 21Z"/><path fill="none" stroke="#245931" d="M10 12q6 7 5 17M15 22l7-10"/></>;
      case "Butter":
      case "Cheddar": return <><path fill="#e99226" d="M3 12l17-7 9 7v10l-17 6-9-6Z"/><path fill={fill} d="M3 12l17-7 9 7-17 7Z"/><path d="M12 19v9"/><path stroke="#fff5a6" d="M9 12l11-4"/></>;
      case "Cocoa":
      case "Chips":
      case "Pepper": return <>{[[10,11],[23,14],[14,24]].map(([x,y]) => <g key={x} transform={`translate(${x} ${y})`}>
        <path fill={fill} d="M-6 0Q-1-6 0-8L6 0C9 7-10 7-6 0Z"/><path stroke="#d4926c" d="M-2 0l2-3"/>
      </g>)}</>;
    }
  };
  return <g stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paint()}</g>;
}

export function IngredientIcon({ flavour }: { flavour: Flavour }) {
  return <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><Stamp flavour={flavour}/></svg>;
}

export function MixingBowl({ flavour, ms, pouring }: { flavour?: Flavour; ms: number; pouring: boolean }) {
  const level = ms / POUR_MS;
  const fill = flavour ? colour[flavour] : "#ffd386";
  const top = 135 - 60 * level;
  return <svg viewBox="0 0 300 180" aria-hidden="true">
    <ellipse cx="148" cy="162" rx="119" ry="12" fill="#7a4028" opacity=".24"/>
    <g stroke={ink} strokeWidth="3" strokeLinejoin="round">
      <g transform="rotate(-29 126 107)">
        <rect x="117" y="6" width="14" height="122" rx="7" fill="#bd693d"/>
        <path fill="#efb473" d="M118 65q7-6 13 0l9 37h-31Z"/>
        <path stroke="#ffe5af" d="M122 16v39"/>
      </g>
      <path fill="#d0f0db" d="M43 76Q52 146 99 159H201Q249 146 257 76Z"/>
      <path fill="#70b4a3" stroke="none" d="M47 86Q74 140 147 145Q233 141 254 82Q242 146 201 157H99Q62 149 47 86"/>
      <ellipse cx="150" cy="76" rx="111" ry="22" fill="#91d0bc"/>
      <ellipse cx="150" cy="76" rx="99" ry="15" fill="#498c80"/>
      <path fill="#fff1cb" stroke="none" d="M57 79Q81 63 100 69Q153 51 181 72Q232 63 243 79Q147 100 57 79"/>
      {level > 0 && <ellipse cx="154" cy="76" rx={Math.min(85, 9 + level * 102)} ry={5 + 8 * level} fill={fill} stroke="none"/>}
      <path d="M71 106q6 18 20 25" fill="none" stroke="white" strokeWidth="7" strokeLinecap="round"/>
      <rect x="112" y="102" width="76" height="42" rx="11" fill="#fff4d3"/>
      <path stroke="#ce7040" strokeWidth="2" d="M119 113h62m-62 10h62m-62 10h62"/>
      <rect x="115" y={Math.max(105, top + 5)} width="70" height={140 - Math.max(105, top + 5)} rx="5" fill={fill} stroke="none"/>
      {flavour && <g transform={pouring ? "translate(179 14) rotate(42 29 25)" : "translate(188 5) rotate(10 29 25)"}>
        <path d="M1 11H61V46Q61 52 55 52H7Q1 52 1 46Z" fill={fill}/>
        <path fill="none" d="M61 20h10q15 10 0 20H61"/>
        <rect x="-2" y="4" width="66" height="9" rx="4" fill="#fff0c9"/>
        <g transform="translate(18 20) scale(.8)"><Stamp flavour={flavour}/></g>
      </g>}
      {pouring && <path d="M199 12Q172 3 164 72" strokeWidth="10" strokeLinecap="round" fill="none" stroke={fill}/>}
    </g>
    {pouring && [0,1,2].map(i=><circle key={i} cx={154 + Math.sin(ms/85+i*4)*22} cy={70 - (ms/25+i*11)%30} r="3" fill={fill}/>)}
  </svg>;
}

const atAngle = (i: number, n: number, w: number, h: number) => {
  const a = i * Math.PI * 2 / n;
  return { cx: 150 + w * Math.cos(a), cy: 80 + h * Math.sin(a) };
};

export function Pastry({ order, bake }: { order: BakeryOrder; bake: Bake }) {
  const id = useId();
  const { dish } = order;
  const filling = colour[order.mixes[bake.mix ?? order.mix]];
  const heat = (bake.pull ?? order.pull) / BAKE_MS;
  const crust = `hsl(${44 - 20 * heat} 91% ${93 - 29 * heat - Math.max(0, heat - 0.76) * 138}%)`;
  const finish = order.finishes[bake.finish ?? order.finish];
  return <g stroke={ink} strokeWidth="3" strokeLinejoin="round">
    <defs>
      <radialGradient id={id} cx="40%" cy="30%" r="75%">
        <stop stopColor="#ffe4a2"/><stop offset=".61" stopColor={crust}/><stop offset="1" stopColor="#a44721"/>
      </radialGradient>
    </defs>
    <ellipse cx="150" cy="104" rx="136" ry="69" opacity=".21" stroke="none" fill="#3c1413"/>
    {dish === "bread" ? <>
      <rect x="27" y="40" width="246" height="104" rx="51" fill="#b45b2b"/>
      <rect x="27" y="25" width="246" height="106" rx="53" fill={`url(#${id})`}/>
      {[0,1,2,3].map(i => <path key={i} transform={`translate(${95+i*44} 36)`} d="M0 0Q-30 18-33 61Q-13 47 0 0" fill="#ffdda0" stroke="#b16334" strokeWidth="2"/>)}
    </> : dish === "biscuits" ? order.marks.map(({x,y}) =>
      <g key={x+y} transform={`translate(${x} ${y})`}>
        <ellipse cy="8" rx="42" ry="31" fill="#ba632e"/>
        <ellipse rx="42" ry="31" fill={`url(#${id})`}/>
        <ellipse rx="35" ry="25" fill="none" stroke="#ffe4a8" strokeDasharray="3 5"/>
      </g>) : dish === "cake" ? <>
      <path fill={crust} d="M39 72H261V102A111 58 0 0 1 39 102Z"/>
      <path fill={filling} d="M39 86A111 58 0 0 0 261 86V96A111 58 0 0 1 39 96Z"/>
      <ellipse cx="150" cy="75" rx="111" ry="61" fill={`url(#${id})`}/>
      {heat > .55 && <ellipse cx="150" cy="74" rx="104" ry="55" fill="#fff4df" stroke="#be774c"/>}
    </> : <>
      <ellipse cx="150" cy="96" rx="116" ry="65" fill="#ad5836"/>
      <ellipse cx="150" cy="80" rx="118" ry="67" fill={filling}/>
      {Array.from({length:28},(_,i) => <ellipse key={i} {...atAngle(i,28,108,59)} rx="15" ry="10" fill={crust} stroke="#aa5a2d" strokeWidth="2"/>)}
      <ellipse cx="150" cy="80" rx="99" ry="53" fill={`url(#${id})`}/>
      {[-1,0,1].map(i=><path key={i} transform={`translate(${135+i*31} 75) rotate(${i*24})`} fill={filling} d="M8 0q7-28 14 0q-7 24-14 0"/>)}
    </>}
    {bake.glaze !== undefined && GLAZES[bake.glaze] && (dish === "biscuits" ? order.marks.map(({x,y},i) =>
      <ellipse key={`glaze-${i}`} cx={x} cy={y-2} rx="31" ry="21" fill={GLAZES[bake.glaze!].colour} stroke="#fff3db" strokeWidth="2"/>) :
      <ellipse cx="150" cy={dish === "bread" ? 73 : 78} rx={dish === "bread" ? 101 : 100} ry={dish === "bread" ? 34 : 51} fill={GLAZES[bake.glaze].colour} stroke="#fff3db" strokeWidth="2"/>)}
    {Array.from({length:16},(_,i)=> <ellipse key={i} {...atAngle(i,16,i%3===0?44:82,i%3===0?30:40)} rx="3" ry="2.4" fill={filling} stroke="none"/>)}
    {bake.extras?.map(({x,y,finish: topping},i) => <g key={`extra-${i}`} transform={`translate(${x - 14} ${y - 14}) scale(.85)`}>
      <Stamp flavour={order.finishes[topping]}/>
    </g>)}
    {bake.marks?.map(({x,y},i) => <g key={i} transform={`translate(${x - 17} ${y - 17}) scale(1.07)`}>
      <ellipse cx="17" cy="25" rx="13" ry="6" fill="#683128" stroke="none" opacity=".28"/>
      <Stamp flavour={finish}/>
    </g>)}
  </g>;
}

export function Oven({ order, bake, ms, turned }: { order: BakeryOrder; bake: Bake; ms: number; turned: boolean }) {
  return <svg viewBox="0 0 300 180" aria-hidden="true" stroke={ink} strokeWidth="3">
    <rect x="5" y="6" width="290" height="169" rx="22" fill="#ae3b31"/>
    <rect x="11" y="12" width="278" height="148" rx="17" fill="#ed7150" stroke="#ffac69"/>
    <rect x="20" y="19" width="260" height="134" rx="14" fill="#432327"/>
    <rect x="27" y="26" width="246" height="120" rx="11" fill={`hsl(22 82% ${18+ms/300}%)`}/>
    {[0,1,2].map(i=><path key={i} stroke="#ffb24d" strokeWidth="4" d={`M44 ${39+i*8}h212`}/>)}
    <rect x="34" y="119" width="232" height="12" rx="5" fill="#b98d7d"/>
    <g transform="translate(45 11) scale(.7)">
      <g transform={turned ? "rotate(180 150 90)" : undefined}>
        <Pastry order={order} bake={{...bake, pull:ms}}/>
      </g>
    </g>
    <path d="M48 30L31 70M78 30L33 130" opacity=".2" stroke="#fff" strokeWidth="10"/>
    <rect x="85" y="152" width="130" height="16" rx="8" fill="#ffcf89"/>
  </svg>;
}
