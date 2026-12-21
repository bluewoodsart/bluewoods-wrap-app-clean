// Keeps finalized and provisional Web Speech results separate on a single recognition session.
export function splitSpeechResults(results, finalized) {
  const chunks = [], provisional = [];
  for (let index=0; index<results.length; index++) {
    const result=results[index], transcript=(result?.[0]?.transcript||"").trim();
    if (result?.isFinal) {
      if (!finalized.has(index)) { finalized.add(index); if(transcript) chunks.push(transcript); }
    } else if (transcript && !finalized.has(index)) provisional.push(transcript);
  }
  return {final:chunks.join(" "),interim:provisional.join(" ")};
}
export function joinSpeechText(original, addition, limit=8000) {
  if (!addition) return original.slice(0,limit);
  return (original.trimEnd() ? original.trimEnd()+" "+addition.trim() : addition.trim()).slice(0,limit);
}
