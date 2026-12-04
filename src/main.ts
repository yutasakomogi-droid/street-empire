import Phaser from 'phaser';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow/latin-600.css';
import './style.css';
import {RacingScene} from './game/scene';
import {tracks} from './game/tracks';
import {telegramInit} from './net';
async function start(){
  telegramInit();
  await document.fonts.load('italic 800 24px "Barlow Condensed"');
  new Phaser.Game({
    type:Phaser.AUTO,parent:'stage',backgroundColor:'#1d282c',
    scale:{mode:Phaser.Scale.RESIZE,width:window.innerWidth,height:window.innerHeight},
    render:{antialias:true,powerPreference:'high-performance'},
    fps:{target:60},audio:{noAudio:true},scene:new RacingScene(tracks.docklands),
    input:{keyboard:false,touch:false,mouse:false},banner:false
  });
}
void start();
