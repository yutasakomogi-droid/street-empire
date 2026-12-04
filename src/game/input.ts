import type {Controls} from '../physics/car';
const keys:Record<string,string>={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'hand'};
export class DriverInput {
  private down=new Set<string>();
  private touches=new Map<number,string>();
  active=true;
  constructor(onPause:()=>void) {
    window.addEventListener('keydown',e=>{
      if(e.code==='Escape' && !e.repeat) {e.preventDefault();onPause();return;}
      if(!this.active || !keys[e.code] || (e.target instanceof HTMLButtonElement && e.code==='Space'))return;
      e.preventDefault();this.down.add(e.code);
    });
    window.addEventListener('keyup',e=>this.down.delete(e.code));
    document.querySelectorAll<HTMLButtonElement>('[data-control]').forEach(button=>{
      button.addEventListener('pointerdown',e=>{
        if(!this.active)return;e.preventDefault();button.setPointerCapture(e.pointerId);
        this.touches.set(e.pointerId,button.dataset.control!);button.classList.add('held');
      });
      const release=(e:PointerEvent)=>{this.touches.delete(e.pointerId);if(![...this.touches.values()].includes(button.dataset.control!))button.classList.remove('held');};
      button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
    });
  }
  clear(){this.down.clear();this.touches.clear();document.querySelectorAll('.held').forEach(e=>e.classList.remove('held'));}
  read():Controls {
    const held=new Set([...this.down].map(k=>keys[k]).concat([...this.touches.values()]));
    return {gas:held.has('gas'),brake:held.has('brake'),hand:held.has('hand'),steer:Number(held.has('right'))-Number(held.has('left'))};
  }
}
