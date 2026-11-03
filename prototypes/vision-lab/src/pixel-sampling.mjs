// OpenCV-style sampling for the pinned Python WebEyeTrack input contract.
// RGB stays RGB; the preview's CSS mirror is not part of model preprocessing.
const roundedByte=v=>Math.max(0,Math.min(255,Math.floor(v+.5)));
export function warpRgbaLinear(source,inverseH,width,height){
 const out=new ImageData(width,height),s=source.data,d=out.data,sw=source.width,sh=source.height;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const z=inverseH[2][0]*x+inverseH[2][1]*y+inverseH[2][2];
  if(!Number.isFinite(z)||Math.abs(z)<1e-12)continue;
  // INTER_LINEAR's 5-bit interpolation table; zero outside the source image.
  const u=Math.round(32*(inverseH[0][0]*x+inverseH[0][1]*y+inverseH[0][2])/z)/32;
  const v=Math.round(32*(inverseH[1][0]*x+inverseH[1][1]*y+inverseH[1][2])/z)/32;
  const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy,off=4*(y*width+x);
  const x0=ix>=0&&ix<sw,x1=ix+1>=0&&ix+1<sw,y0=iy>=0&&iy<sh,y1=iy+1>=0&&iy+1<sh;
  const a=x0&&y0?4*(iy*sw+ix):-1,b=x1&&y0?4*(iy*sw+ix+1):-1;
  const c0=x0&&y1?4*((iy+1)*sw+ix):-1,e=x1&&y1?4*((iy+1)*sw+ix+1):-1;
  const wa=(1-fx)*(1-fy),wb=fx*(1-fy),wc=(1-fx)*fy,we=fx*fy;
  for(let c=0;c<3;c++)d[off+c]=roundedByte(
   (a<0?0:s[a+c])*wa+(b<0?0:s[b+c])*wb+(c0<0?0:s[c0+c])*wc+(e<0?0:s[e+c])*we);
  d[off+3]=255;
 }
 return out;
}
export function resizeRgbaLinear(source,width,height){
 if(source.width<1||source.height<1)throw new Error('Empty eye crop.');
 const out=new ImageData(width,height),s=source.data,d=out.data,sw=source.width,sh=source.height;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  // OpenCV resize uses pixel centres, unlike a second corner homography.
  const u=Math.max(0,Math.min(sw-1,(x+.5)*sw/width-.5));
  const v=Math.max(0,Math.min(sh-1,(y+.5)*sh/height-.5));
  const ix=Math.floor(u),iy=Math.floor(v),jx=Math.min(ix+1,sw-1),jy=Math.min(iy+1,sh-1);
  const fx=Math.round((u-ix)*2048)/2048,fy=Math.round((v-iy)*2048)/2048,off=4*(y*width+x);
  for(let c=0;c<3;c++)d[off+c]=roundedByte(
   s[4*(iy*sw+ix)+c]*(1-fx)*(1-fy)+s[4*(iy*sw+jx)+c]*fx*(1-fy)+
   s[4*(jy*sw+ix)+c]*(1-fx)*fy+s[4*(jy*sw+jx)+c]*fx*fy);
  d[off+3]=255;
 }
 return out;
}
