import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

// Profiles in millimetres, from the underside up the outside wall and
// back down the inside. The two open seams line up exactly with the canvas.
type Ring = [y: number, radius: number, color?: number];
const ivory=0xffedc8, jade=0x156258, teal=0x23796a, pine=0x10483e;
const red=0xb94826, honey=0xe8a33d, clay=0xb96438;
const foot:Ring[]=[
  [3.6,0,clay],[3.5,28,clay],[2.3,31,0x894524],[0,32,0x893b20],[0,35.3,clay],
  [1.6,36.6,clay],[4.6,36.5,clay],[5.4,36.3,0x96451c],[6.2,38.7,pine],
  [7.5,40.6,jade],[9.7,43.3,jade],[10,43.6,honey],[10.8,44.4,honey],
  [11.1,44.7,red],[13,46.4,red],[13.3,46.7,ivory],[14,47.2,ivory],
];
const wall:Ring[]=[
  [14,47.2],[18,49.9],[24,53.1],[31,55.7],[39,57.7],[48,58.7],[55,58.9],
  [62.5,58.6],[70,57.7],[76,56.6],[83,55.1],[89,54],[94,53.4],
  [99,53.2],[103,53.35],[107,53.75],[111,54.4],
];
const lip:Ring[]=[
  [111,54.4,ivory],[112,54.65,ivory],[112.25,54.72,red],[113.75,55.15,red],
  [114.05,55.25,honey],[115.2,55.66,honey],[115.54,55.79,pine],[116.8,56.3,jade],
  [119.1,57.1,teal],[121,57.5,jade],[122.5,57.1,jade],[124,55.9,teal],
  [125,54,teal],[124.7,52,jade],[123.5,50.6,pine],[121.9,50,jade],
  [119.3,49.55,teal],[118.6,49.4,ivory],
];
const bowl:Ring[]=[
  [115,48.6,0xf6dfb7],[110,47.8,0xf1d6a9],[102,47.25,0xe7c396],[95,47.4,0xe5be90],
  [87,48.55,0xe4bd91],[77,50.7,0xddb389],[66,52.5,0xd9ab80],[54,53,0xd1a477],
  [43,52.2,0xc99c72],[34,50.3,0xbf9269],[27,47.6,0xb7825d],[22,44.5,0xae7953],
  [18,40.5,0xae7750],[15,35,0xc48d63],[13.4,28,0xd3a06d],[12.8,19,0xd8a977],
  [12.8,0,0xe6b787],
];

// The atole wets the bowl a little way up the wall. Let its outer edge
// run into the clay so the hand-thrown oval never leaves a sliver of air.
export function wettedRadius(height:number) {
  for (let i=1;i<bowl.length;i++) {
    const [y,r]=bowl[i], [py,pr]=bowl[i-1];
    if (height>=y && y!==py) return (r+(pr-r)*(height-y)/(py-y)+1.15)*.001;
  }
  return .021;
}

// Along the handle from the thumb rest back to the lower join. Its oval
// cross section flattens and spreads where the pulled clay meets the slip.
const pull=[
  // x, y, in-plane radius, depth radius, glaze
  [49.6,99.6,9.7,13.4,pine],[53.7,99.6,9.4,13,pine],[58,100.6,8.6,12.1,jade],
  [63,101.8,7.6,11.3,teal],[69,102.45,7.1,10.5,teal],[76,102.4,7,10,teal],
  [83.2,101.4,6.85,9.7,jade],[89.3,99.5,6.8,9.55,jade],[94.45,96.4,6.76,9.45,jade],
  [98.8,92.5,6.7,9.2,jade],[101.9,87.4,6.7,9,jade],[103.9,81.6,6.65,8.9,jade],
  [104.5,75.5,6.6,8.85,jade],[103.96,69.35,6.5,8.7,jade],[102.2,63.5,6.4,8.65,jade],
  [99.4,58,6.37,8.5,jade],[95.7,53.1,6.37,8.5,jade],[91.3,49.1,6.37,8.45,jade],
  [85.9,45.95,6.47,8.5,jade],[80.3,43.55,6.58,8.5,jade],[74.5,41.7,6.85,8.9,jade],
  [69,40.4,7.35,9.6,jade],[64,39.15,8.2,10.5,jade],[59.4,37.8,9,11.2,pine],
  [53.65,37.8,8.4,10.8,pine],
];

const {sin,cos,PI}=Math;

// The basket, rolled lip, foot and loop are batched. Split out only the
// paintable skin so a ray through the handle hole can never stamp the rim.
function turn(rings:Ring[][],sides:number,paint:boolean,small:boolean) {
  const p:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[];
  const tint=new Color();
  function point(x:number,y:number,z:number,u:number,v:number,shade:number) {
    p.push(x*.001,y*.001,z*.001);
    if (paint) uv.push(u,v);
    else color.push(tint.r*shade,tint.g*shade,tint.b*shade);
  }
  const joins:number[]=[];
  function stitch(row:number,n:number,lowerPole=false,upperPole=false) {
    for (let j=0;j<n;j++) {
      const a=row+j, b=a+n+1;
      if (!lowerPole) index.push(a,a+1,b);
      if (!upperPole) index.push(a+1,b+1,b);
    }
  }
  for (const section of rings) {
    for (let i=0;i<section.length;i++) {
      const [y,r,hex]=section[i],row=p.length/3;
      if (hex) tint.setHex(hex);
      for (let j=0;j<=sides;j++) {
        const a=(j/sides-.5)*PI*2;
        // Slightly out of round, with restrained turning lines. The foot
        // stays level. At the centre of the picture a=0, u=v=.5.
        const ripple=1+.0062*sin(2*a+.027*y)+.0028*sin(3*a-.017*y);
        const radius=r*ripple;
        const height=y+Math.min(1,r/25,y/20)*(.46*sin(a)+.24*sin(3*a));
        point(radius*sin(a),height,radius*cos(a),j/sides,(y-14)/97,
          .968+.036*sin(3*a+y*.155)+.027*cos(6*a+y*.32));
      }
      joins.push(row,row+sides);
      if (i) stitch(row-sides-1,sides,!section[i-1][1],!r);
    }
  }
  if (!paint) {
    const n=small?8:16;
    // Keep the short arc which sits on the peg identical at both levels.
    for (let i=0;i<pull.length;i+=small && (i<8 || i>=12)?2:1) {
      const [x,y,r,w,hex]=pull[i],row=p.length/3;
      tint.setHex(hex);
      const a=pull[Math.max(0,i-1)],b=pull[Math.min(i+1,pull.length-1)];
      const theta=Math.atan2(b[1]-a[1],b[0]-a[0]);
      for (let j=0;j<=n;j++) {
        const angle=j/n*PI*2,d=r*cos(angle);
        point(x-d*sin(theta),y+d*cos(theta),w*sin(angle),0,0,.88+.12*cos(angle));
      }
      joins.push(row,row+n);
      if (i) stitch(row-n-1,n);
    }
  }
  const mesh=new BufferGeometry();
  mesh.setAttribute("position",new Float32BufferAttribute(p,3));
  if (paint) mesh.setAttribute("uv",new Float32BufferAttribute(uv,2));
  else mesh.setAttribute("color",new Float32BufferAttribute(color,3));
  mesh.setIndex(index);
  mesh.computeVertexNormals();
  // Share shading across the texture seam, including under a glancing sun.
  const normals=mesh.getAttribute("normal"),a=new Vector3(),b=new Vector3();
  for (let i=0;i<joins.length;i+=2) {
    const j=joins[i],k=joins[i+1];
    a.fromBufferAttribute(normals,j).add(b.fromBufferAttribute(normals,k)).normalize();
    normals.setXYZ(j,a.x,a.y,a.z);
    normals.setXYZ(k,a.x,a.y,a.z);
  }
  return mesh;
}

export function cupClay(segments:number,small:boolean) {
  const thin=(profile:Ring[],keep:number[])=>small?keep.map(i=>profile[i]):profile;
  const sole=thin(foot,[0,4,7,9,10,14,16]);
  const side=thin(wall,[0,2,5,7,10,13,16]);
  const rim=thin(lip,[0,2,5,7,9,12,14,17]);
  const inside=thin(bowl,[0,3,7,10,13,16]);
  return {
    trim:turn([sole,[...rim,...inside]],segments,false,small),
    paint:turn([side],segments,true,small),
  };
}
