const two=n=>String(n).padStart(2,'0');
export function displayTime(seconds){
  const cs=Math.floor(seconds*100+1e-7);
  return two(Math.floor(cs/6000))+':'+two(Math.floor(cs/100)%60)+'.'+two(cs%100);
}

// Accept elapsed seconds or a pasted clock reading, including long songs.
export function parseTime(text){
  const value=text.trim().replace(',','.');
  if(!/^\d+(?::[0-5]?\d){0,2}(?:\.\d+)?$/.test(value))return null;
  const parts=value.split(':');
  const seconds=parts.reduce((sum,p)=>sum*60+Number(p),0);
  return Number.isFinite(seconds)?seconds:null;
}
