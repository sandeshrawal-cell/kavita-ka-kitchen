import {planWeek} from './core.js';
self.onmessage=({data})=>{
 try{self.postMessage({value:planWeek(...data)});}
 catch(error){self.postMessage({error:error.message});}
};
