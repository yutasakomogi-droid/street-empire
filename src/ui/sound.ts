export class EngineAudio {
  enabled=false;
  private context?:AudioContext;
  private engine?:OscillatorNode;
  private gain?:GainNode;
  toggle() {
    this.enabled=!this.enabled;
    if(this.enabled && !this.context){
      const ctx=this.context=new AudioContext(),osc=this.engine=ctx.createOscillator(),gain=this.gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      osc.type='sawtooth';filter.type='lowpass';filter.frequency.value=320;gain.gain.value=0;
      osc.connect(filter).connect(gain).connect(ctx.destination);osc.start();
    }
    if(this.enabled)void this.context?.resume();
    if(!this.enabled)this.update(0,false,true);
  }
  update(rpm:number,throttle:boolean,paused:boolean){
    if(!this.context || !this.engine || !this.gain)return;
    const t=this.context.currentTime;
    this.engine.frequency.setTargetAtTime(28+rpm*10,t,.08);
    this.gain.gain.setTargetAtTime(this.enabled&&!paused?(throttle?.052:.025):0,t,.07);
  }
}
