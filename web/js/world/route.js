// x,z: centre of landmark. Park on the nearby road facing the next stop.
export const stops=[
 ['Plaza del Pulso','Plaza',0,0,4,.1,90,'¿Quién ayudaría a Lucía en el metro?','Conocer a Lucía'],
 ['Taller de relojes','Taller',-24,-6,5,.3,105,'¿Qué mide el reloj de Andrea?','Explorar los relojes'],
 ['Laboratorio','Laboratorio',-4,-17,5,.14,150,'¿Cómo se identificó cada síncope?','Revisar la muestra'],
 ['Observatorio','Observatorio',22,-10,5,-.35,195,'¿Qué cambia al añadir señales?','Comparar resultados'],
 ['Estación de metro','Metro',19,10.5,6.6,-.21,240,'¿Y si Lucía ignora el primer aviso?','Bajar al andén'],
 ['Faro','Faro',-18,13,3.5,.15,120,'¿Hasta dónde llega el prototipo?','Ver conclusiones']
].map(([title,short,x,z,r,yaw,seconds,question,action],i)=>({title,short,x,z,r,yaw,seconds,question,action,i}));
export const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');
let t=0;
for(const s of stops){s.slot=clock(t)+' – '+clock(t+=s.seconds)}
export const road=[[-30,2.5],[-32,-4],[-28,-13],[-18,-15],[-4,-9],[6,-10],[14,-17],[23,-17],[30,-11],[30,-4],[22,-1],[15,0],[10,6],[10,13],[15,19],[11,23],[0,21],[-16,21],[-26,15],[-29,9]];
export const boulevard=[[-30,2.5],[-24,2.5],[-13,4],[0,8],[10,8]];
export const parks=[[0,8,-1.79],[-24,2.5,1.66],[-4,-9,1.415],[22,-1,-1.321],[15.35,19,-.029],[-16,21,-1.844]];
// A single shoreline for the plan, the 3D terrain and the driving boundary.
export const shore=Array.from({length:96},(_,i)=>{
 const a=i/96*2*Math.PI, r=1+.04*Math.sin(5*a)+.038*Math.cos(8*a)+.016*Math.sin(17*a);
 return [43*r*Math.cos(a),31*r*Math.sin(a)];
});
