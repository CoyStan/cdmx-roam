import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import { dress } from "../../core/env";

// Pulled spout on a rolled navy rim, a bent strap handle and two ochre
// pinstripes. The body and its floral transfer share a single draw.
const dark=0x0a333b,blue=0x11545d,sea=0x17777a;
const yolk=0xf0a332,white=0xffedcb,inside=0xe8d9b8;
// Height, unpinched radius, amount of spout flare, enamel. Millimetres.
const shell=[
  [3,0,dark],[3,58,dark],[0,61,dark],[0,69,blue],[2,71,blue],[5,71,dark],
  [6,70,sea],[12,73,sea],[14,73.5,white],[15,73.8,yolk],[18,74.4,yolk],
  [19,74.5,sea],[32,75,sea],[79,71.5,sea],[121,65,sea],[137,62,sea],
  [144,62,sea,.06],[152,62,sea,.18],[160,62.5,sea,.416],[166,63,sea,.6],
  [170,63.8,yolk,.724],[172,64.2,white,.79],[173,64.5,sea,.82],
  [180,66,sea,1],[181,67,dark,1],[183,69,blue,1],[186,69,dark,1],
  [188,67,dark,1],[188,64,blue,1],[186,62,dark,1],[182,62,white,1],
  [179,61,white,.94],[175,60,white,.836],[165,58,white,.55],
  [151,57,inside,.137],[138,57,inside],[120,60,inside],[78,66,0xc7b396],
  [32,69,0xb49474],[11,65,0x956344],[8,57,0xaa7950],[8,0,0x986443],
];
const strap=[
  [59,154],[70,156],[81,158],[94,159],[104,158],[112,155],[119,150],
  [124,142],[126,133],[126,123],[124,112],[120,100],[115,90],[107,79],
  [97,70],[89,65],[79,60],[68,56],
];

const transfer=/* glsl */`
{
  if (vJarra.y>.009 && vJarra.y<.18) {
    vec2 uv=vJarra;
    float a=atan(uv.y-.092,mod(uv.x+.109,.118)-.059);
    vec2 flower=vec2(mod(uv.x+.109,.118)-.059,uv.y-.092);
    float d=length(flower);
    float petal=.021+.009*cos(7.*a+.5);
    float edge=max(.00036,fwidth(d));
    vec3 cream=vec3(1.,.861,.592);
    vec3 yellow=vec3(.978,.404,.024);
    float mask=1.-smoothstep(petal-edge,petal+edge,d);
    vec2 dots=vec2(abs(flower.x)-.039,flower.y);
    mask=max(mask,1.-smoothstep(.003-edge,.003+edge,length(dots)));
    diffuseColor.rgb=mix(diffuseColor.rgb,cream,mask);
    diffuseColor.rgb=mix(diffuseColor.rgb,yellow,1.-smoothstep(.009-edge,.009+edge,d));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.081,.026),1.-smoothstep(.004-edge,.004+edge,d));
    vec2 field=uv*310.;
    vec3 p=fract(floor(field).xyx*vec3(.1097,.10871,.1533));
    p+=dot(p,p.zyx+27.39);
    vec3 rng=fract((p.xxy+p.yzz)*p.zyx);
    float aa=max(.046,length(fwidth(field))*.4);
    float r=.036+pow(rng.z,3.)*.172;
    float spot=1.-smoothstep(r-aa,r+aa,length(fract(field)-.22-.56*rng.xy));
    diffuseColor.rgb=mix(diffuseColor.rgb,cream,.76*spot*(1.-smoothstep(.08,.36,aa)));
  }
  totalEmissiveRadiance+=diffuseColor.rgb*(.064+.33*uNight);
}
`;

export function peltre(light:boolean) {
  const p:number[]=[],uv:number[]=[],colors:number[]=[],ix:number[]=[];
  const {sin,cos,PI}=Math,color=new Color();
  function point(x:number,y:number,z:number,tone:number,u=0,v=0) {
    p.push(x*.001,y*.001,z*.001);
    uv.push(u,v);
    colors.push(color.r*tone,color.g*tone,color.b*tone);
  }
  function connect(before:number,n:number,first=false,last=false) {
    for (let j=0;j<n;j++) {
      const a=before+j,b=a+n+1;
      if (!first) ix.push(a,a+1,b);
      if (!last) ix.push(a+1,b+1,b);
    }
  }
  const n=light?44:68;
  for (let i=0;i<shell.length;i++) {
    const [h,r,tint,flare=0]=shell[i];
    color.setHex(tint);
    for (let j=0;j<=n;j++) {
      const a=(j/n-.5)*PI*2;
      const wing=flare*Math.max(0,(-sin(a)-.8)*5)**2;
      const pattern=i>=6 && i<=24;
      point(r*sin(a)-50*wing,h,r*cos(a)*(1-.16*wing),.977+.023*cos(a*4),
        pattern?a*.0751:0,pattern?h*.001:i>24?.2:0);
    }
    if (i) connect((i-1)*(n+1),n,i===1,i===shell.length-1);
  }
  const offset=p.length/3;
  for (let i=0;i<strap.length;i++) {
    const [x,y]=strap[i],a=strap[Math.max(0,i-1)],b=strap[Math.min(i+1,strap.length-1)];
    const t=Math.atan2(b[1]-a[1],b[0]-a[0]);
    color.setHex(i===0||i===strap.length-1 ? dark:blue);
    for (let j=0;j<=10;j++) {
      const angle=j*.2*PI,r=4.25*cos(angle);
      point(x-r*sin(t),y+r*cos(t),11*sin(angle),.86+.14*cos(angle));
    }
    if (i) connect(offset+(i-1)*11,10);
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(p,3));
  geo.setAttribute("color",new Float32BufferAttribute(colors,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geo.setIndex(ix);geo.computeVertexNormals();
  const enamel=dress(new MeshStandardMaterial({vertexColors:true,roughness:.265}),"peltre",shader=>{
    shader.vertexShader="varying vec2 vJarra;\n"+shader.vertexShader.replace("#include <uv_vertex>","vJarra=uv;");
    shader.fragmentShader="varying vec2 vJarra;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>",transfer);
  });
  const mesh=new Mesh(geo,enamel);
  mesh.name="Jarra de peltre";
  return mesh;
}
