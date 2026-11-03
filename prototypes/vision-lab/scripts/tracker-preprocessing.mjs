// Reviewed input-contract corrections for WebEyeTrack@75fbd2f5. The pinned
// vendor remains byte-identical; fail closed if a source anchor drifts.
export const PREPROCESSING_REVISION='python-parity-v1-2026-11-03';
function once(source,from,to){
 if(source.split(from).length!==2)throw new Error('Pinned preprocessing patch no longer matches: '+from.slice(0,70));
 return source.replace(from,to);
}
function section(source,from,until,replacement){
 if(source.split(from).length!==2||source.split(until).length!==2)throw new Error('Pinned preprocessing section no longer matches.');
 const start=source.indexOf(from),end=source.indexOf(until,start);
 if(end<start)throw new Error('Pinned preprocessing section order changed.');
 return source.slice(0,start)+replacement+'\n\n'+source.slice(end);
}
export function patchTrackerPreprocessing(source){
 for(const [from,to] of [
  ['normFaceLandmarks: Point[]','normFaceLandmarks: [number, number, number][]'],
  ['estimateFaceWidth(faceLandmarks);','estimateFaceWidth(normFaceLandmarks.map(p => [p[0], p[1]]));'],
  ['normFaceLandmarks as [number, number][]','normFaceLandmarks'],
  ['Math.floor(landmark.x * width)','landmark.x * width'],
  ['Math.floor(landmark.y * height)','landmark.y * height'],
  ['landmarks.map((l: NormalizedLandmark) => [l.x, l.y])','landmarks.map((l: NormalizedLandmark) => [l.x, l.y, l.z])'],
  ['this.intrinsicsMatrix = createIntrinsicsMatrix(width, height);','this.intrinsicsMatrix = createIntrinsicsMatrix(width, height);\n      this.intrinsicsMatrixSet = true;'],
  ["computeEAR(result.faceLandmarks[0], 'left')","computeEAR(result.faceLandmarks[0].map(p => ({...p, x:p.x*frame.width, y:p.y*frame.height})), 'left')"],
  ["computeEAR(result.faceLandmarks[0], 'right')","computeEAR(result.faceLandmarks[0].map(p => ({...p, x:p.x*frame.width, y:p.y*frame.height})), 'right')"],
 ])source=once(source,from,to);
 return source;
}
export function patchMathPreprocessing(source){
 for(const [from,to] of [
  ['data[i * matrix.columns + j]','data[j * matrix.rows + i]'],
  ['faceLandmarks: [number, number][]','faceLandmarks: [number, number, number][]'],
  ['faceLandmarks.map(([u, v]) => convertUvToXyz(perspectiveMatrix, u, v, initialZGuess))','faceLandmarks.map(([u, v, z]) => convertUvToXyz(perspectiveMatrix, u, v, z))'],
  ['matrixToEuler(faceR);','matrixToEuler(inverse(faceR));'],
  ['multiplyVecByMat(p, finalR.transpose())','multiplyVecByMat(p, inverse(finalR))'],
  ['Math.sqrt(faceR.get(0, i) ** 2 + faceR.get(1, i) ** 2 + faceR.get(2, i) ** 2)','Math.sqrt(finalR.get(0, i) ** 2 + finalR.get(1, i) ** 2 + finalR.get(2, i) ** 2)'],
  ['Math.round(projected[0] / zVal)','Math.trunc(projected[0] / zVal)'],
  ['Math.round(projected[1] / zVal)','Math.trunc(projected[1] / zVal)'],
  ['let srcPts: Point[] = [leftTop, leftBottom, rightBottom, rightTop];','let srcPts: Point[] = [leftTop, leftBottom, rightBottom, rightTop].map(p => p.map(Math.fround)) as Point[];'],
  ['x + dx * facePaddingCoefs[0],','Math.fround(x + dx * facePaddingCoefs[0]),'],
  ['y + dy * facePaddingCoefs[1],','Math.fround(y + dy * facePaddingCoefs[1]),'],
  ['Math.round(top_eyes_patch[1])','Math.trunc(top_eyes_patch[1])'],
  ['Math.round(bottom_eyes_patch[1] - top_eyes_patch[1])','Math.trunc(bottom_eyes_patch[1]) - Math.trunc(top_eyes_patch[1])'],
 ])source=once(source,from,to);
 source=section(source,'export function warpImageData(','export function cropImageData(',`export function warpImageData(srcImage: ImageData, H: number[][], outWidth: number, outHeight: number): ImageData {
  return warpRgbaLinear(srcImage, inverse(new Matrix(H)).to2DArray(), outWidth, outHeight);
}`);
 source=section(source,'    // Step 8: Obtain new homography matrix','// ============================================================================\n// Face Origin and Head Vector',`    return resizeRgbaLinear(eye_patch, dstImgSize[0], dstImgSize[1]);
}
`);
 return "import {warpRgbaLinear,resizeRgbaLinear} from '../../../../../src/pixel-sampling.mjs';\n"+source;
}
