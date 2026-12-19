import {parentPort} from 'node:worker_threads';
import {loadImage} from '@napi-rs/canvas';
import {render} from './cards.js';

const decode=async bytes=>bytes && loadImage(Buffer.from(bytes)).catch(()=>undefined);
parentPort.on('message',async ({card,header,people})=>{
  try{
    const images=new Map();
    for(const [id,bytes] of people)images.set(id,await decode(bytes));
    const png=render(card,await decode(header),images);
    parentPort.postMessage({png});
  }catch(error){parentPort.postMessage({error:error.message});}
});
