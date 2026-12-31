import { memo } from "react";

/** Hand-plotted pixel icons, drawn as crisp SVG rectangles so the HUD matches the world. */
const C: Record<string, string> = {
  K: "#241c3a", W: "#fff8ea", P: "#ff8fb4", R: "#e2476e", Y: "#ffd27a", O: "#e8903f", B: "#5f9fd8", N: "#2f6db0",
  S: "#f3c9a4", G: "#52a672", D: "#8d5d3b", V: "#a78be0", L: "#cfc6e6", T: "#c99561",
};
const ART = {
  hug: ["..DD..KK..", ".DDDDKKKK.", ".DSSDKSSK.", ".SSSSSSSS.", "..SS..SS..", ".NNSSSSPP.", "NNNSSSSPPP", "NNNNPPPPPP", ".NNN..PPP.", ".NN....PP."],
  hands: ["..........", "NN......PP", "NNN....PPP", ".NNS..SPP.", "..SSSSSS..", "...SSSS...", "..SSSSSS..", ".NNS..SPP.", "NNN....PPP", "NN......PP"],
  dance: ["....YYYY..", "....Y..Y..", "....Y..Y..", "..YYY..Y..", "..YY.YYY..", ".....YY...", ".P......P.", "PPP....PPP", ".P......P.", ".........."],
  flower: ["...PPP....", "..PRRPP...", "..PRYRP...", "..PPRPP...", "...PPP....", "....G.....", "..G.G.GG..", "..GGGGG...", "....G.....", "....G....."],
  sit: ["..........", ".DD.......", ".DT.......", ".DT.......", ".DT.......", ".DTTTTTT..", ".DDDDDDD..", ".D.....D..", ".D.....D..", ".D.....D.."],
  stand: ["....SS....", "....SS....", "...BBBB...", "..BBBBBB..", "..S.BB.S..", "....BB....", "....NN....", "...N..N...", "...N..N...", "...D..D..."],
  release: ["NN......PP", "NNN....PPP", ".NNS..SPP.", "..SS..SS..", "..S....S..", "..SS..SS..", ".NNS..SPP.", "NNN....PPP", "NN......PP", ".........."],
  wave: ["...S.S....", "..SS.SS.S.", "..SS.SS.SS", "..SS.SS.SS", "S.SSSSSSSS", "SSSSSSSSS.", ".SSSSSSSS.", "..SSSSSS..", "...SSSS...", "...BBBB..."],
  heart: ["..........", ".RR...RR..", "RPPR.RRRR.", "RPRRRRRRR.", "RRRRRRRRR.", ".RRRRRRR..", "..RRRRR...", "...RRR....", "....R.....", ".........."],
  laugh: ["..YYYYYY..", ".YYYYYYYY.", "YYKYYYYKYY", "YKYKYYKYKY", "YYYYYYYYYY", "YKKKKKKKKY", "YKRRRRRRKY", ".YKRRRRKY.", "..YKKKKY..", "...YYYY..."],
  sparkle: ["....Y.....", "....Y.....", "...YWY....", ".YYWWWYY..", "...YWY.Y..", "....Y..W..", "....Y.YWY.", ".V.....Y..", "VWV.......", ".V........"],
  smile: ["..YYYYYY..", ".YYYYYYYY.", "YYKYYYYKYY", "YYKYYYYKYY", "YYYYYYYYYY", "YPYYYYYYPY", "YYKYYYYKYY", ".YYKKKKYY.", "..YYYYYY..", ".........."],
  menu: ["..........", ".WWWWWWWW.", ".WWWWWWWW.", "..........", ".WWWWWWWW.", ".WWWWWWWW.", "..........", ".WWWWWWWW.", ".WWWWWWWW.", ".........."],
  close: ["..........", ".WW....WW.", ".WWW..WWW.", "..WWWWWW..", "...WWWW...", "...WWWW...", "..WWWWWW..", ".WWW..WWW.", ".WW....WW.", ".........."],
  journal: [".RRRRRRRR.", ".RRYRRRRR.", ".RRYYYYRR.", ".RRRRRRRR.", ".RRYYYRRR.", ".RRRRRRRR.", ".RRRRRRRR.", ".WWWWWWWR.", ".RRRRRRRR.", ".....YY..."],
  look: ["..BB..BB..", ".BBBBBBBB.", "BBBBBBBBBB", "BB.BBBB.BB", "...BBBB...", "...YYYY...", "...BBBB...", "..BBBBBB..", "..BBBBBB..", ".........."],
  chat: [".WWWWWWWW.", "WWWWWWWWWW", "WWVWVWVWWW", "WWWWWWWWWW", "WWWWWWWWWW", ".WWWWWWWW.", "..WWW.....", "..WW......", "..W.......", ".........."],
  music: ["...VVVVVV.", "...VVVVVV.", "...V....V.", "...V....V.", "...V....V.", ".VVV..VVV.", "VVVV.VVVV.", "VVVV.VVVV.", ".VV...VV..", ".........."],
  sound: ["....W.....", "...WW..B..", ".WWWW...B.", ".WWWW.B.B.", ".WWWW.B.B.", ".WWWW.B.B.", ".WWWW...B.", "...WW..B..", "....W.....", ".........."],
  mute: ["....W.....", "...WW.....", ".WWWW.R.R.", ".WWWW.RRR.", ".WWWW..R..", ".WWWW.RRR.", ".WWWW.R.R.", "...WW.....", "....W.....", ".........."],
  gift: ["..PP..PP..", "...PPPP...", "YYYYPPYYYY", "YYYYPPYYYY", "..........", "RRRRPPRRRR", "RRRRPPRRRR", "RRRRPPRRRR", "RRRRPPRRRR", ".........."],
  door: ["..NNNNNN..", ".NNBBBBNN.", ".NBBBBBBN.", ".NBBBBBBN.", ".NBBBBBBN.", ".NBBBBYBN.", ".NBBBBBBN.", ".NBBBBBBN.", ".NBBBBBBN.", ".NNNNNNNN."],
  send: ["..........", "WW........", "WWWW......", ".WWWWWW...", "..PPWWWWWW", "..PPWWWWWW", ".WWWWWW...", "WWWW......", "WW........", ".........."],
  moon: ["...YYYY...", "..YYYY....", ".YYYY.....", ".YYY...W..", ".YYY......", ".YYYY.....", ".YYYYY..Y.", "..YYYYYYY.", "...YYYYY..", ".........."],
  lantern: ["....KK....", "...KKKK...", "..KKKKKK..", "..KYYYYK..", "..KYWWYK..", "..KYWWYK..", "..KYOOYK..", "..KYYYYK..", "...KKKK...", ".........."],
  lanternOff: ["....LL....", "...LLLL...", "..LLLLLL..", "..L....L..", "..L....L..", "..L....L..", "..L....L..", "..L....L..", "...LLLL...", ".........."],
  key: ["..YYYY....", ".YY..YY...", ".Y....Y...", ".YY..YY...", "..YYYY....", "...YY.....", "...YYYY...", "...YY.....", "...YYYY...", "...YY....."],
  idea: ["...YYYY...", "..YYWYYY..", "..YWYYYY..", "..YYYYYY..", "..YYYYYY..", "...YYYY...", "...LLLL...", "...LLLL...", "....LL....", ".........."],
  cup: ["...W.W....", "....W.W...", "..........", ".PPPPPPP..", ".PDDDDDPP.", ".PPPPPPP.P", ".PPPPPPPP.", ".PPPPPPP..", "..PPPPP...", "WWWWWWWWW."],
  pizza: ["DDDDDDDDDD", "TTTTTTTTTT", ".YYRRYYYY.", ".YYRRYYGY.", "..YYYYYY..", "..YYYRRY..", "...YYRR...", "...YGYY...", "....YY....", "....YY...."],
  tree: ["...PPPP...", "..PWPPPP..", ".PPPPPWPP.", ".PWPPPPPP.", ".PPPPWPPP.", "..PPPPPP..", "....DD....", "....DD....", "....DD....", "..GGGGGG.."],
  drop: ["....B.....", "....B.....", "...BBB....", "...BBB....", "..BBBBB...", "..BWBBB...", ".BWBBBBB..", ".BBBBBBB..", "..BBBBB...", ".........."],
  cards: ["..WWWWWW..", "..WVVVVW..", "PPWVWWVW..", "PRWVWVVW..", "PRWVVWVW..", "PRWVVVVW..", "PRWVWVVW..", "PPWVVVVW..", "PPWWWWWW..", ".PPPPP...."],
  star: ["....Y.....", "....Y.....", "...YYY....", "YYYYYYYYY.", ".YYWYWYY..", "..YYYYY...", "..YYYYY...", ".YYY.YYY..", ".Y.....Y..", ".........."],
  // reactions
  react: [".RR....RR.", "RPPR..RRRR", "RPRRRRRRRR", "RRKRRRRKRR", "RRKRRRRKRR", ".RRRRRRRR.", "..RKRRKR..", "...RKKR...", "....RR....", ".........."],
  kiss: ["..........", "..RR..RR..", ".RRRRRRRR.", "RRPPRRPPRR", "RKKKKKKKKR", ".RRRRRRRR.", "..RPPPPR..", "...RRRR...", "..........", ".........."],
  comfort: ["..RR.RR...", ".RPRRRRR..", ".RRRRRRR..", "..RRRRR...", "...RRR....", "....R.....", "S.......S.", "SS.SSS.SS.", ".SSSSSSS..", "..SSSSS..."],
  five: ["Y...Y...Y.", ".Y.....Y..", "....Y.....", ".SS...SS..", "SSSS.SSSS.", "SSSS.SSSS.", ".SSS.SSS..", ".NNN.PPP..", ".NN...PP..", ".NN...PP.."],
  blow: ["......RR.R", ".....RPRRR", ".....RRRRR", "......RRR.", ".......R..", ".RR.RR....", "RRPRPRR...", "RKKKKKR...", ".RRRRR....", "..RRR....."],
  cheer: ["Y...SS...Y", "....SS....", "S...SS...S", "BB..BB..BB", ".BBBBBBBB.", "...BBBB...", "...BBBB...", "...N..N...", "...N..N...", "...D..D..."],
  petals: [".PP....P..", "PPRP..PRP.", ".PP....P..", "....PP....", "...PRRP...", "....PP....", ".P......P.", "PRP....PRP", ".P......P.", ".........."],
  shy: ["..YYYYYY..", ".YYYYYYYY.", "YYYYYYYYYY", "YKKYYYYKKY", "YYYYYYYYYY", "PPYYYYYYPP", "YYYYKKYYYY", ".YYYYYYYY.", "..YYYYYY..", ".........."],
  sad: ["..YYYYYY..", ".YYYYYYYY.", "YYYYYYYYYY", "YYKYYYYKYY", "YYKYYYYKYY", "YBYYYYYYYY", "YBYYKKYYYY", ".YYKYYKYY.", "..YYYYYY..", ".........."],
  sleepy: ["VVVVV.....", "...VV.....", "..VV......", ".VV.......", "VVVVV.....", "......LLLL", "........L.", ".......L..", "......LLLL", ".........."],
  // cinema
  film: ["KWKKWKKWK.", "WKKWKKWKK.", "KKKKKKKKKK", "KVVVVVVVVK", "KVVYVVVVVK", "KVVYYVVVVK", "KVVYVVVVVK", "KVVVVVVVVK", "KKKKKKKKKK", ".........."],
  play: ["..........", "..WW......", "..WWWW....", "..WWWWWW..", "..WWWWWWWW", "..WWWWWWWW", "..WWWWWW..", "..WWWW....", "..WW......", ".........."],
  pause: ["..........", ".WWW..WWW.", ".WWW..WWW.", ".WWW..WWW.", ".WWW..WWW.", ".WWW..WWW.", ".WWW..WWW.", ".WWW..WWW.", ".WWW..WWW.", ".........."],
  back: ["..........", "....W...W.", "...WW..WW.", "..WWW.WWW.", ".WWWWWWWW.", ".WWWWWWWW.", "..WWW.WWW.", "...WW..WW.", "....W...W.", ".........."],
  forward: ["..........", ".W...W....", ".WW..WW...", ".WWW.WWW..", ".WWWWWWWW.", ".WWWWWWWW.", ".WWW.WWW..", ".WW..WW...", ".W...W....", ".........."],
  expand: ["WWW....WWW", "WW......WW", "W.W....W.W", "..........", "..........", "..........", "..........", "W.W....W.W", "WW......WW", "WWW....WWW"],
  shrink: ["W........W", ".W.W..W.W.", "..WW..WW..", ".WWW..WWW.", "..........", "..........", ".WWW..WWW.", "..WW..WW..", ".W.W..W.W.", "W........W"],
  screen: ["..........", "YYY....YYY", "Y........Y", "..WWWWWW..", "..WVVVVW..", "..WVVVVW..", "..WWWWWW..", "Y........Y", "YYY....YYY", ".........."],
  popcorn: ["...YWY....", ".YWWYWWY..", "YWYWWWYWY.", ".WWYWYWW..", ".RWRWRWR..", ".RWRWRWR..", ".RWRWRWR..", ".RWRWRWR..", "..RWRWR...", ".........."],
  book: [".GGGGGGGG.", ".GYYYYYYG.", ".GGGGGGGG.", ".GGWWWWGG.", ".GGGGGGGG.", ".GYYYYYYG.", ".GGGGGGGG.", ".GWWWWWWG.", ".GGGGGGGG.", ".........."],
  poetry: [".RRRRRRRR.", ".RPPPPYYR.", ".RRPRPRRR.", ".RPPPPYYR.", ".RRRRRRRR.", ".RPPPRRRR.", ".RRRRRRRR.", ".WWWWWWWR.", ".RRRRRRRR.", ".........."],
  pen: [".......RR.", "......RRR.", ".....YYR..", "....YYY...", "...YYY....", "..KKY.....", ".KKKK.....", ".KKKK.....", ".KKKK.....", ".........."],
  washi: [".PP.YY.BB.", ".PP.YY.BB.", ".PP.YY.BB.", ".WW.WW.WW.", ".PP.YY.BB.", ".PP.YY.BB.", ".PP.YY.BB.", "..........", "..........", ".........."],
  bookmark: ["...YYYY...", "...GGGG...", "...GWWG...", "...GWWG...", "...GGGG...", "...GGGG...", "...GGGG...", "...G..G...", "...P..P...", "...P..P..."],
  cash: ["..YYYYYY..", ".YWWWWWWY.", ".YYYYYYYY.", "YYGGGGGGYY", "YYGYYYYGYY", "YYGYYYYGYY", "YYGGGGGGYY", "DDDDDDDDDD", "DDDDYYDDDD", "DDDDDDDDDD"],
  ribbon: [".PP....PP.", "PPPP..PPPP", ".PPYYYYPP.", "..TTTTTT..", ".TTTPTTTT.", ".TTTPTTTT.", ".TTTYYTTT.", ".TTTPTTTT.", ".TTTTTTTT.", ".........."],
  cat: [".O......O.", ".OO....OO.", ".OOOOOOOO.", ".OKOOOKOO.", ".OOOPPOOO.", ".OOOOOOOO.", "..OOOOOOO.", "..O.O.O.OO", "..........", ".........."],
  upgrade: ["....YY....", "...YYYY...", "..YYWWYY..", ".YYYYYYYY.", "...YYYY...", "...YYYY...", "...YYYY...", "...YYYY...", "..YYYYYY..", ".........."],
  note: ["..........", "WWWWWWWWWW", "WLLWWWWLLW", "WWWLWWLWWW", "WWWWRRWWWW", "WWWWWWLWWW", "WLLWWWWLLW", "WWWWWWWWWW", "..........", ".........."],
  bell: ["....YY....", "...YYYY...", "..YYWWYY..", "..YYYYYY..", "..YYYYYY..", ".YYYYYYYY.", ".YYYYYYYY.", "YYYYYYYYYY", "....WW....", ".........."],
} as const;
export type IconName = keyof typeof ART;

export default memo(function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const rows = ART[name];
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges" className="shrink-0">
      {rows.flatMap((r, y) => [...r].map((ch, x) => (C[ch] ? <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={C[ch]} /> : null)))}
    </svg>
  );
});
