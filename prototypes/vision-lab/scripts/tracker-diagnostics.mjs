// Build-time instrumentation of the pinned source. Never changes model
// weights, preprocessing, the upstream filter or its clipped public output.
export function patchTrackerDiagnostics(source) {
  if(source.includes('const filteredNormPog ='))throw new Error('Pinned tracker diagnostic patch no longer matches.');
  const replacements=[
    ['const tic5 = performance.now();','const filteredNormPog = kalmanOutput.slice();\n    const tic5 = performance.now();'],
    ['normPog: kalmanOutput,','normPog: kalmanOutput,\n      ...{rawNormPog: normPog[0].slice(), filteredNormPog},'],
  ];
  for(const [from,to] of replacements){
    if(source.split(from).length!==2)throw new Error('Pinned tracker diagnostic patch no longer matches.');
    source=source.replace(from,to);
  }
  return source;
}
