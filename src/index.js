import StudioInterface from './core/StudioInterface.js';
import StudioView from './ui/StudioView.js';
import BoardLibrary from './audio/BoardLibrary.js';
import Workshop from './audio/Workshop.js';
import Player from './audio/Player.js';
import Exporter from './export/Exporter.js';

const api = new StudioInterface({player:new Player(),exporter:new Exporter(),workshop:new Workshop(),library:new BoardLibrary()});
const key = 'pluck-up:session:1';
const session = {
  status:'Autosave ready',
  schedule() {
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.flush(),350);
  },
  flush() {
    clearTimeout(this.timer);
    try {
      localStorage.setItem(key,JSON.stringify(api.save()));
      this.status='Saved on this device';
    } catch { this.status='Autosave unavailable · Save to file'; }
  },
};
try {
  const data=localStorage.getItem(key);
  if(data) {api.open(JSON.parse(data));session.status='Saved on this device';}
} catch {session.status='Could not restore local session';}
const app=new StudioView(api,session);
window.addEventListener('pagehide',e=>{
  session.flush();
  if(!e.persisted) app.dispose();
});
