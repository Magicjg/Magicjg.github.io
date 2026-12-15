const models = {
  phone:[390,844,13,48],
  tablet:[820,1093,32,20],
  laptop:[1440,900,27,10],
  monitor:[1440,810,23,4]
};
const metals = {
  silver:["#626b77","#f9fcff","#c2c8d1","#474f5a","#edf1f7"],
  black:["#0b0e16","#68707a","#313641","#101116","#575962"],
  gold:["#935c51","#ffebe0","#f6c2af","#9a635a","#ffd9be"]
};
const gradients = {
  mint:["#d2ffe2","#71dcc6","#147f8b"],
  violet:["#faebff","#c6a8fc","#6050c6"],
  dusk:["#fff2b9","#ff9b7d","#a23375"]
};

export function draw(canvas,image,settings) {
  const {kind,metal,angle,shadow,bg,color,fit,zoom,pan} = settings;
  const ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  const [w,h,border,r] = models[kind];
  const laptop = kind==="laptop", monitor = kind==="monitor", phone = kind==="phone";
  const width = w+border*2, height = h+border*2;
  const extra = monitor ? 238 : laptop ? 52 : 0;
  const palette = metals[metal];
  const x = -width/2, y = -(height+extra)/2, bottom = y+height;
  const radius = laptop || monitor ? 31 : r+border;
  function gradient(x1,y1,x2,y2,colors) {
    const grad = ctx.createLinearGradient(x1,y1,x2,y2);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    return grad;
  }
  function rect(a,b,c,d,radius,fill) {
    ctx.beginPath();
    ctx.roundRect(a,b,c,d,radius);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.clearRect(0,0,W,H);
  if (bg!=="none") {
    rect(0,0,W,H,0,bg==="flat" ? color : gradient(0,0,W,H,gradients[bg]));
    if (bg!=="flat") {
      const glow = ctx.createRadialGradient(W*.28,H*.17,0,W*.28,H*.17,W*.63);
      glow.addColorStop(0,"#ffffff5c");
      glow.addColorStop(1,"#ffffff00");
      rect(0,0,W,H,0,glow);
    }
  }

  // Orthographic projection. The same transform maps pointer movement into screen coordinates.
  const yaw = angle*Math.PI/180, tilt = Math.sin(yaw)*.18;
  const depth = Math.sin(yaw)*(phone ? 32 : 26);
  const bodyWidth = width+(laptop ? 260 : 0);
  const scale = .86*Math.min(W/(bodyWidth*Math.cos(yaw)+Math.abs(depth)),H/(height+extra+bodyWidth*Math.abs(tilt)));
  ctx.save();
  ctx.translate(W/2,H/2);
  ctx.scale(scale,scale);
  ctx.transform(Math.cos(yaw),tilt,0,1,0,0);
  const matrix = ctx.getTransform();
  if (shadow) {
    ctx.save();
    ctx.shadowColor = "#07112099";
    ctx.shadowBlur = Math.min(W,H)*.038;
    ctx.shadowOffsetY = Math.min(W,H)*.036;
    rect(x+6,y+8,width-12,height-12,radius,"#080916");
    if (extra) rect(monitor ? -235 : -bodyWidth*.32,bottom+extra-25,monitor ? 470 : bodyWidth*.64,20,8,"#0a1123");
    ctx.restore();
  }
  const edge = gradient(0,y,0,bottom,palette);
  if (monitor) {
    rect(-128,bottom-22,256,extra,14,gradient(0,bottom,0,bottom+extra,[palette[3],palette[2],palette[1],palette[0]]));
    rect(-250,bottom+extra-27,500,27,12,gradient(-250,0,250,0,palette));
  }
  if (depth) rect(x+Math.min(depth,0),y,width+Math.abs(depth),height,radius,edge);
  if (phone) {
    for (const [side,offset,length] of [[1,225,95],[-1,170,34],[-1,236,62],[-1,314,62]]) {
      rect(side*width/2-3+(side*depth>0?depth:0),y+offset,6,length,3,palette[3]);
    }
  }
  rect(x,y,width,height,radius,gradient(x,y,-x,bottom,palette));
  const rim = phone ? 4 : 6;
  rect(x+rim,y+rim,width-2*rim,height-2*rim,radius-rim,"#090a10");

  const sx = -w/2, sy = y+border;
  const ratio = (fit==="cover" ? Math.max(w/image.width,h/image.height) : Math.min(w/image.width,h/image.height))*zoom;
  const dw = ratio*image.width, dh = ratio*image.height;
  const dx = Math.max(0,(dw-w)/2), dy = Math.max(0,(dh-h)/2);
  ctx.save();
  rect(sx,sy,w,h,r,"#101119");
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image,-dw/2+pan.x*dx,sy+(h-dh)/2+pan.y*dy,dw,dh);
  ctx.restore();
  if (phone) {
    rect(-48,sy+10,96,23,12,"#07080c");
    rect(26,sy+15,13,13,7,"#191d2c");
    rect(30,sy+17,5,5,3,"#314064");
  } else {
    rect(-6,y+border/2-4,12,12,6,"#141a28");
    rect(-2,y+border/2-2,5,5,3,"#35405c");
  }
  if (laptop) {
    rect(-bodyWidth/2,bottom-7,bodyWidth,extra+7,[5,5,42,42],gradient(0,bottom,0,bottom+extra,[palette[1],palette[2],palette[0],palette[3]]));
    rect(-145,bottom-7,290,20,[0,0,15,15],palette[0]);
  }
  ctx.restore();
  return {inverse:matrix.inverse(),dx,dy};
}
