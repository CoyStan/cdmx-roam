import type { JobId } from "./copy";

// A short run of souvenir prints for the empty photo corners. Each uses
// warm stock and up to three spot colours. All the artwork is local.
const paper="#fff1ce", ink="#0c3438", sun="#ffbb30", clay="#dd4629", rose="#f85582", blue="#1358ae", jade="#159986";
const cut=(c:string,d:string)=>'<path fill="'+c+'" d="'+d+'"/>';
const line=(c:string,w:number,d:string,dash="")=>'<path fill="none" stroke="'+c+'" stroke-width="'+w+'"'+
  (dash?' stroke-dasharray="'+dash+'"':"")+' d="'+d+'"/>';
const dot=(x:number,y:number,r:number,c:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const at=(transform:string,art:string)=>'<g transform="'+transform+'">'+art+'</g>';
const sky=(c:string)=>cut(c,"M0 0H180V132H0Z");
const star=(x:number,y:number,s:number,c:string)=>at("translate("+x+" "+y+") scale("+s+")",
  cut(c,"M0-12Q1-2 11 0Q2 1 0 12Q-1 2-11 0Q-2-1 0-12Z"));
const mirror=(art:string)=>art+at("translate(180) scale(-1 1)",art);

// Glazed earthenware, scalloped awning, a first cup set aside for Beto.
function steam() {
  return sky(sun)+dot(108,53,45,paper)+cut(ink,"M0 0H93L0 55ZM0 109L180 89V132H0Z")+
    cut(clay,"M0 0H78L0 35ZM0 36L81 0H98Q103 19 84 15Q85 32 65 24Q66 41 46 34Q46 50 26 44Q22 60 0 57Z")+
    cut(paper,"M0 13L35 0H60L0 25ZM22 40L39 32L15 4H0V12ZM61 22L77 15L63 0H44Z")+
    cut(clay,"M99 48C111 33 73 29 110 8C91 28 123 29 99 48M118 45Q106 35 123 28Q116 37 118 45Z")+
    line(ink,6,"M108 68L151 24M56 72Q14 39 31 77L50 88M115 67Q150 42 139 73L118 86")+
    dot(151,24,4,ink)+dot(151,24,1.5,paper)+
    cut(clay,"M42 52Q81 47 126 51L123 62Q147 87 113 108L59 112Q23 91 46 63Z")+
    cut(ink,"M42 52Q83 46 126 51Q103 60 42 52M46 61L123 58L123 63L46 66Z")+
    line(paper,3,"M44 74Q74 90 83 67Q94 87 125 70M46 91Q81 105 120 89")+
    cut(paper,"M82 77L88 85L82 94L76 85ZM65 82L70 87L66 91L61 86ZM98 81L103 85L99 90L95 86Z")+
    line(sun,5,"M150 91C174 75 174 104 148 105")+
    cut(sun,"M119 83H156L152 110Q137 116 124 112Z")+cut(ink,"M121 85Q137 80 154 85Q141 91 121 85")+
    line(paper,2,"M0 124L80 116M100 121L180 112");
}

// The victory's laurel is the same shape in the morning and in the mirror.
function angel(x:number,y:number,k:number,c:string) {
  return at("translate("+x+" "+y+") scale("+k+")",
    cut(c,"M0 19L-8 16L-28 3L-21 16L-30 13Q-19 28-6 26L-11 38H9L5 27Q20 26 30 9L23 12L28 0L9 14L8 6L4 7L4 20ZM-13 40H13V45H8V106H-8V45H-13Z")+
    dot(-1,14,4,c)+line(c,3,"M11 1a5 5 0 1 1-10 0a5 5 0 1 1 10 0"));
}

function petalo() {
  const fans=cut(rose,"M72 39C38 19 54-7 72 32ZM68 46C27 52 31 21 56 35ZM70 55C44 77 29 52 56 49Z")+
    line(paper,2,"M57 17L68 32M46 37L65 44M47 57L66 50");
  const face=cut(rose,"M57 42C64 9 116 6 124 41C135 84 48 88 57 42Z")+
    cut(paper,"M65 39Q72 20 90 24Q77 28 65 39")+
    mirror(dot(75,46,5,ink)+dot(74,44,1.6,paper)+line(paper,3,"M67 54l9 1"))+
    line(ink,2.6,"M82 52Q90 62 99 51");
  return sky(ink)+dot(24,93,43,sun)+angel(29,56,.79,ink)+star(15,24,.61,paper)+star(163,21,.85,sun)+
    at("translate(18 1) rotate(8 90 47)",
      line(sun,2.4,"M90 109C65 122 121 125 82 147")+
      cut(rose,"M77 60L104 61Q119 82 104 91Q123 100 132 69Q146 102 101 102L95 100L97 109L85 109L88 102Q59 103 77 60Z")+
      cut(paper,"M81 68Q100 62 100 84Q90 108 79 87Z")+
      line(rose,8,"M76 81L55 74M102 75L117 81M79 93L74 99M102 94L108 98")+dot(55,74,5,rose)+dot(117,81,4,rose)+
      line(rose,3,"M55 74L47 71M55 74L54 66M55 74L47 76")+
      mirror(fans)+face);
}

function taxi() {
  const wheel=dot(0,0,14,ink)+dot(0,0,8,paper)+dot(0,0,4,ink);
  return sky(sun)+dot(129,28,36,paper)+
    cut(ink,"M0 42H12V29H24V43H32V35H42V89H0ZM143 48V32H157V17H174V29H180V92H143Z")+
    cut(paper,"M31 87V40H44Q44 20 61 15L64 5L69 15Q88 20 88 40H101V87Z")+
    cut(ink,"M34 42H100V46H34ZM48 40Q50 24 63 18L53 40ZM62 40L65 18L69 40ZM78 40L68 18Q84 26 84 40Z")+
    line(ink,28,"M37 63H99","4 6")+
    cut(ink,"M0 94L180 74V132H0Z")+cut(paper,"M0 115L48 114L0 123ZM70 132L137 115L176 115L121 132Z")+
    at("rotate(-6 94 88)",
      cut(rose,"M18 79L47 72L71 48H121L146 70L164 74V94L18 99Z")+
      cut(ink,"M55 71L75 52H93V71ZM99 52H118L136 71H99ZM83 47V40H107V47Z")+
      cut(paper,"M85 41H104V45H85ZM58 70L75 53H82L67 70ZM103 53H110L102 68ZM17 82L165 78L167 100H12Z")+
      line(ink,4,"M47 78H149","6 6")+cut(ink,"M69 84H80V87H69ZM108 84H119V87H108ZM14 91H33V96H14Z")+
      at("translate(52 99)",wheel)+at("translate(137 99)",wheel));
}

function tripod() {
  return sky(clay)+cut(ink,"M0 0H55L30 132H0ZM180 0L148 45L168 132H180Z")+
    cut(sun,"M41 132L143 8L160 0H180V91L139 132Z")+
    line(ink,6,"M90 76L49 138M90 76L89 139M90 76L133 136")+
    line(paper,2,"M34 123Q17 100 56 78M34 123L28 131")+
    cut(ink,"M25 63Q25 37 64 27L121 33L125 81L74 84Q42 63 20 96Z")+
    cut(clay,"M33 63L59 37L46 61ZM33 73L57 56L50 69Z")+cut(paper,"M27 55Q28 39 52 34Q33 41 27 55")+
    cut(paper,"M62 32L128 35V77L62 80Z")+line(ink,38,"M66 56H92","3 3")+
    cut(ink,"M87 28H137V84H87Z")+cut(sun,"M91 33H133V79H91Z")+
    dot(113,57,20,ink)+dot(119,56,16,paper)+dot(119,56,12,ink)+dot(123,51,4,paper)+
    star(143,30,1.65,paper)+star(155,54,.52,ink);
}

// Mamá's bag, recognisable on the luggage rack by two whole lemons and
// the cut one. The cream crescent on the left is the bus wheel.
function lemons() {
  const fruit=cut(ink,"M0-10Q8-24 17-18Q14-11 0-10M-3-9Q-16-6-16-19Q-7-18-3-9")+
    cut(sun,"M-5-11Q5-13 11-5L12 5L8 11L0 14Q-15 13-12-3Z");
  return sky(jade)+cut(paper,"M0 39L180 16V72L0 95Z")+
    cut(ink,"M0 0H72V24L0 34ZM136 0H180V12L136 18ZM0 99L180 76V132H0Z")+
    line(jade,4,"M34-2V32M143-8V23M19 50V73M26 49V72M33 49V71")+
    dot(13,119,35,ink)+dot(13,119,25,paper)+dot(13,119,20,ink)+
    at("rotate(6 103 72)",
      line(ink,7,"M81 42C78 0 124 0 121 42")+
      cut(ink,"M42 36H161L147 118H56Z")+cut(paper,"M48 46H155L145 102H57Z")+
      line(sun,4,"M49 40H155","3 4")+line(jade,4,"M59 110H144")+
      cut(jade,"M78 34H85V51H78ZM118 34H125V51H118Z")+
      at("translate(71 80) rotate(-28)",fruit)+at("translate(132 75) rotate(22)",fruit)+
      dot(101,70,20,sun)+dot(101,70,15,paper)+dot(101,70,12,sun)+
      line(paper,2.5,"M86 70H116M94 57L108 83M94 83L108 57"));
}

function opera() {
  const ticket=cut(ink,"M0 0H74V11A6 6 0 0 0 74 23V34H0V23A6 6 0 0 0 0 11Z")+
    line(paper,2,"M53 3V31","4 3")+line(paper,4,"M59 10H68M59 17H68M59 24H68")+
    star(26,17,1,sun)+line(sun,2,"M8 17H17M35 17H44");
  const muse=cut(ink,"M18 26H38V63H18Z")+dot(28,39,8,sun)+dot(28,40,5,ink)+
    dot(28,40,3,paper)+cut(paper,"M25 61L26 50L20 43L28 46L36 43L30 50L32 61Z");
  return sky(ink)+star(9,12,.65,paper)+star(158,35,1,sun)+star(169,12,.5,paper)+
    cut(paper,"M14 104V22H20V17H36V22H42V27Q78 16 114 27V22H120V17H136V22H142V104Z")+
    line(sun,31,"M45 42H114","3 4")+muse+at("translate(100)",muse)+
    cut(clay,"M69 24V17H75V10H81V17H87V24ZM75 49L49 37L67 41L60 28L74 38L78 26L82 38L96 28L89 41L107 37L81 49Z")+
    cut(ink,"M41 46Q78 52 115 46V63H41Z")+line(sun,10,"M44 55H115","2 5")+dot(78,47,7,ink)+dot(78,47,5,sun)+
    cut(clay,"M13 61Q78 67 143 61L149 75Q78 83 7 75Z")+
    line(sun,3,"M13 60Q78 66 143 60M6 76Q78 84 150 76")+
    line(paper,4,"M17 67Q78 74 141 67","3 5")+line(ink,23,"M18 93H140","9 5")+
    at("translate(50 75) rotate(14)",cut(clay,"M-2-2H76V36H-2Z")+ticket)+
    at("translate(88 90) rotate(-16)",cut(sun,"M-2-2H76V36H-2Z")+ticket);
}

function mirrorShot() {
  return sky(clay)+cut(ink,"M0 13L180 81V132H0Z")+
    line(paper,10,"M0 98L180 126","10 10")+line(paper,10,"M-11 106L169 134","10 10")+
    at("rotate(-6 90 64)",cut(ink,"M84-8H95L101 30H83ZM23 23H157Q172 23 169 38L164 80Q163 93 150 93H30Q18 93 16 80L11 38Q9 23 23 23Z")+
      line(paper,2,"M23 27H157Q167 27 165 38L160 80Q159 89 150 89H30Q22 89 20 80L15 38Q14 27 23 27Z")+
      dot(86,59,25,sun)+angel(86,41,.46,ink)+
      cut(sun,"M109 83V71H118V60H131L136 69H151V82ZM31 80V62H43V43H57V81Z")+
      cut(ink,"M31 78H151V85H31Z")+line(ink,10,"M47 52H57","2 3")+
      star(119,46,.72,paper)+star(143,51,.38,sun)+star(30,38,.48,paper));
}

function childhood() {
  return sky(paper)+dot(81,75,75,clay)+line(ink,5,"M41 84C-15 44 23-16 77 28M133 65Q169 74 194 36")+
    at("rotate(-12 95 70)",
      cut(ink,"M45 46V35H63V44H87V33H115V46ZM39 43H149Q157 43 157 51V109H34V51Q34 43 39 43")+
      cut(blue,"M33 45H151V104H33Z")+cut(paper,"M42 48H67V59H42ZM118 48H142V59H118Z")+
      cut(ink,"M47 51H63V56H47ZM40 68H53V96H40Z")+
      dot(97,76,30,ink)+dot(97,76,26,paper)+dot(97,76,22,ink)+dot(101,75,17,clay)+
      dot(97,76,11,ink)+star(99,73,.85,paper)+dot(136,90,6,clay))+
    star(123,38,2,paper)+star(141,17,.62,blue)+star(18,83,.78,paper);
}

function dance() {
  // A turning skirt and a lifted heel inside one full frame of the strip.
  return sky(clay)+at("rotate(9 90 66)",
    cut(ink,"M-14 10H194V121H-14Z")+line(paper,6,"M-12 18H198M-12 113H198","8 5")+
    cut(sun,"M23 25H157V106H23ZM-10 25H15V106H-10ZM165 25H190V106H165Z")+
    dot(91,65,39,paper)+cut(clay,"M23 91Q57 110 157 83V106H23Z")+
    cut(ink,"M69 55L58 66L49 59L44 61L58 73L70 63L69 69L39 82Q53 95 88 84L75 67L79 59L92 50L89 46L74 54Z")+
    dot(71,46,8,ink)+dot(61,41,5,ink)+dot(90,48,3,ink)+line(ink,4,"M67 82L63 97L69 98M75 83L85 95H90")+
    dot(111,43,8,ink)+cut(ink,"M103 52L92 46L90 50L101 59L103 72L93 98H100L111 77L126 89L137 82L133 78L128 81L118 68V57L125 63L134 53L131 50L125 56L118 50Z")+
    cut(ink,"M95 40L102 37V32H118L120 37L127 40Z")+line(sun,2,"M46 82Q65 88 80 82")+
    star(42,41,.69,paper)+star(141,69,.75,paper));
}

function tile() {
  const dog=cut(ink,"M42 45L55 47L60 43L59 32L66 39L76 33L74 49L76 56Q85 55 86 65L89 74L83 71L80 83H74V73L64 70L60 83H54L57 63L56 55L48 54Z")+
    cut(sun,"M48 50L60 51L66 48L62 60L58 54L51 53Z")+dot(61,46,1.6,paper);
  return sky(ink)+cut(sun,"M0 93L180 46V132H0Z")+
    at("translate(-14 0) rotate(-9 90 66)",
      cut(ink,"M39 15H149V125H39Z")+cut(paper,"M36 12H144V119H36Z")+
      cut(blue,"M40 16H140V115H40Z")+dot(90,46,23,sun)+star(90,43,.83,paper)+
      mirror(dog)+cut(paper,"M53 83H127L119 91H61Z")+
      line(sun,8,"M45 104H138","6 4")+line(paper,2,"M45 96H135M45 111H135"))+
    cut(ink,"M114 86L176 16L126 94Q117 108 102 107Z")+
    cut(paper,"M118 82L127 72L134 78L126 90Z")+line(blue,3,"M108 106L102 116");
}

export function placecard(id:JobId, invitation?:string):string {
  const art = id==="vera" ? steam : id==="lola" ? petalo : id==="tere" ? taxi :
    invitation==="visita" ? lemons : invitation==="cine" ? opera : invitation==="finish" ? mirrorShot :
    invitation==="azul" ? childhood : invitation==="pie" ? dance : invitation==="monday" ? tile : tripod;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+art()+'</svg>';
}
