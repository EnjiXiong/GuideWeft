import * as tf from '@tensorflow/tfjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
await tf.setBackend('cpu');
await tf.ready();
const path = 'vendor/WebEyeTrack/js/examples/minimal-example/public/web/';
const json = JSON.parse(await readFile(path + 'model.json', 'utf8'));
const chunks = [];
for (const group of json.weightsManifest) for (const p of group.paths) chunks.push(await readFile(path + p));
const bytes = Buffer.concat(chunks);
const model = await tf.loadLayersModel(tf.io.fromMemory({
  modelTopology: json.modelTopology,
  weightSpecs: json.weightsManifest.flatMap(g => g.weights),
  weightData: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
}));
const inputs = model.inputs.map(i => tf.zeros(i.shape.map(d => d ?? 1)));
const prediction = model.predict(inputs);
const outputs = Array.isArray(prediction) ? prediction : [prediction];
const values = await Promise.all(outputs.map(o => o.array()));
if (outputs.length !== 1 || outputs[0].shape.join(',') !== '1,2' || !values.flat(3).every(Number.isFinite))
  throw new Error('Unexpected or nonfinite gaze output');
const record = { status: 'pass', scope: 'Pretrained graph and weights only; zero tensors are not gaze evidence.',
  backend: tf.getBackend(), inputs: inputs.map(i => i.shape), outputs: outputs.map(o => o.shape), values,
  liveGazeAccuracyMeasured: false, facePipelineTested: false };
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/model-smoke.json', JSON.stringify(record, null, 2) + '\n');
tf.dispose([...inputs, ...outputs]); model.dispose();
console.log(JSON.stringify(record, null, 2));
