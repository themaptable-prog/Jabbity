// Original, short, mono PCM chime for the iOS notification bundle.
export function chime() {
  const rate=22050, count=Math.ceil(rate*1.3);
  const out=Buffer.alloc(44+count*2);
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);
  out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);
  out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(count*2,40);
  const tone=(t,hz)=>t<0 ? 0 : Math.min(t*80,1)*Math.exp(-5*t)*Math.sin(2*Math.PI*t*hz);
  for (let i=0; i<count; i++) {
    const t=i/rate, mix=tone(t,659.255)+tone(t-.19,987.767);
    out.writeInt16LE(Math.round(mix*17600*Math.min(1,(count-i)/512)),44+2*i);
  }
  return out;
}
