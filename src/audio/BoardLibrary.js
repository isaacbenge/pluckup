// Optional per-origin cache. Embedded projects always carry their own data.
export default class BoardLibrary {
  async run(action,write=false) {
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('pluck-up-instruments',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('boards',{keyPath:'key'});
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction('boards',write?'readwrite':'readonly');
      const request=action(tx.objectStore('boards'));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
      tx.onerror=()=>reject(tx.error);
    });}finally{db.close();}
  }
  list(){return this.run(store=>store.getAll());}
  save(data){return this.run(store=>store.put({key:data.board.name,data}),true);}
  remove(name){return this.run(store=>store.delete(name),true);}
}
