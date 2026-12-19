import {localDay,zoneLabel} from './zones.js';
import { locale } from './i18n.js';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { drawIcon } from './icons.js';
import { font } from './fonts.js';
import { dateOf, RETENTION_DAYS } from './stats.js';

const logo = await loadImage(readFileSync(new URL('../assets/Flusta.svg',import.meta.url)));

const background='#191a1c', surface='#27282b', stroke='#404145';
const white='#f5f5f5', dim='#d4d5d7', sea='#72cfbc', blue='#91b8ec';
const paper='#faf9f3', aqua='#70e2d1';
const num=n=>n.toLocaleString('ja-JP');

export function ticks(days,limit){
  const step=Math.max(1,Math.ceil((days-1)/(limit-1)));
  return Array.from({length:Math.floor((days-1)/step)+1},(_,i)=>i*step);
}
function movement(move,ui){
  if(move==null)return '';
  if(move==='new')return ui.newEntry;
  return move===0?'—':(move>0?'▲':'▼')+Math.abs(move);
}

function tickLabel(card,index){
  const date=dateOf(card.points[index].day);
  return (card.interval==='monthly'?date.slice(0,7):date.slice(5)).replace('-','/');
}

export function render(card, avatar, avatars=new Map()) {
  const {view,points,totals,uid,days,end}=card;
  const ui=locale(card.lang);
  const {time}=ui;
  const titles={top:ui.postsRank,voice:ui.voiceRank,channels:ui.channelRank,language:ui.language,timezone:ui.timezone};
  const height=card.rows ? 214+Math.max(1,card.rows.length)*56 : view==='help'?774:(view==='privacy'||view==='language'||view==='timezone')?220:view==='heatmap'?760:590;
  const summary=view==='summary';
  const mixed=card.legacy && zoneLabel(card.zone)!=='JST';
  const extra=mixed?48:0;
  const canvas=summary?createCanvas(1920,1080+extra):createCanvas(1500,height*1.5+extra);
  const c=canvas.getContext('2d');
  const scale=summary?4/3:1.5;
  c.scale(scale,scale);
  const name=uid?card.name||uid:card.server;
  const span=days?dateOf(end-days+1).replaceAll('-','.')+'  —  '+dateOf(end).replaceAll('-','.')+'   '+zoneLabel(card.zone):'';
  function box(x,y,w,h,color,r=0) {
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function label(value,x,y,size=18,color=white,bold=false,align='left',max=950) {
    c.font=font(size,bold);
    c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;
    let s=String(value).replace(/[\r\n\t]/g,' ').slice(0,150);
    if(c.measureText(s).width>max) {
      const a=[...s];
      while(a.length && c.measureText(a.join('')+'…').width>max) a.pop();
      s=a.join('')+'…';
    }
    c.fillText(s,x,y);
  }
  function dot(x,y,r,color) {
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  }
  function centeredText(value,x,y,size,color) {
    c.save();
    c.font=font(size,true);
    c.textAlign='left';
    c.textBaseline='alphabetic';
    c.fillStyle=color;
    const m=c.measureText(value);
    c.fillText(value,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
    c.restore();
    return Math.ceil(m.width);
  }
  function brand(x,y,color=paper) {
    c.save();
    c.beginPath();c.roundRect(x,y-16,32,32,7);c.clip();
    c.drawImage(logo,x,y-16,32,32);
    c.restore();
    return x+41+centeredText('Flusta',x+41,y,20,color);
  }
  function portrait(x,y,r,radius=r*.55,row) {
    const image=row?avatars.get(row.id):avatar;
    const initial=row?(row.name||row.id):name;
    box(x-r,y-r,r*2,r*2,'#2b4854',radius);
    if(!image) return label([...initial][0],x,y,Math.round(r*.9),aqua,true,'center');
    c.save();c.beginPath();c.roundRect(x-r,y-r,r*2,r*2,radius);c.clip();
    c.drawImage(image,x-r,y-r,r*2,r*2);c.restore();
  }
  function panel(x,y,w,h){
    box(x,y,w,h,stroke,15);
    box(x+1,y+1,w-2,h-2,surface,14);
  }
  function chart(x,y,w,h,large) {
    const unit=Math.max(...points.map(p=>p.ms))>=3600000?3600000:60000;
    const l=x+41,r=x+w-41,bottom=y+h-32,top=y+60;
    box(x,y+7,11,14,sea,2);label(ui.posts,x+20,y+14,16,sea,true);
    box(x+112,y+13,25,3,blue);dot(x+124,y+14,5,blue);
    label((uid?ui.voice:ui.combined)+(unit===60000?ui.minutesAxis:ui.hoursAxis),x+145,y+14,16,blue,true);
    const steps=4;
    function scale(max) {
      const rough=Math.max(1,max/steps);
      const factor=10**Math.floor(Math.log10(rough));
      return Math.ceil(rough/factor)*factor*steps;
    }
    const a=scale(Math.max(...points.map(p=>p.msgs)));
    const b=scale(Math.max(...points.map(p=>p.ms/unit)));
    const dx=(r-l)/points.length;
    const X=i=>l+(i+.5)*dx;
    const Y=i=>bottom-points[i].ms/unit/b*(bottom-top);
    for(let i=0;i<=steps;i++){
      const yy=bottom-(bottom-top)*i/steps;
      box(l,yy,r-l,1.3,stroke);
      label(num(a*i/steps),l-9,yy,14,sea,true,'right',52);
      label(num(b*i/steps),r+9,yy,14,blue,true,'left',52);
    }
    for(const j of ticks(points.length,card.interval==='monthly'?10:large?14:7)){
      label(tickLabel(card,j),X(j),bottom+22,16,white,true,'center');
    }
    const bw=Math.min(44,dx*.61);
    points.forEach((p,i)=>{
      const h=p.msgs/a*(bottom-top);
      if (h) box(X(i)-bw/2,bottom-h,bw,h,sea,[4,4,0,0]);
    });
    if(points.some(p=>p.ms)){
      c.beginPath();points.forEach((_,i)=>c.lineTo(X(i),Y(i)));
      c.lineJoin='round';c.lineWidth=6;c.strokeStyle=surface;c.stroke();
      c.lineWidth=3;c.strokeStyle=blue;c.stroke();
      if(points.length<=31) points.forEach((_,i)=>{
        dot(X(i),Y(i),5.8,surface);dot(X(i),Y(i),3.8,blue);
      });
    }
    if(!points.some(p=>p.ms||p.msgs)) {
      box(l+10,top+10,r-l-20,bottom-top-20,surface);
      label(ui.empty,(l+r)/2,(top+bottom)/2,18,dim,false,'center');
    }
  }
  function finishCard(){
    if(mixed){
      const y=summary?810:height;
      box(0,y,canvas.width/scale,extra/scale,background);
      label(ui.legacy,32,y+15,15,dim);
    }
    return canvas.toBuffer('image/png');
  }
  if(summary) {
    dashboard(card,{c,box,label,dot,brand,centeredText,portrait,name,span,panel});
    return finishCard();
  }
  box(0,0,1000,height,background);
  const title=titles[view] ?? {help:ui.help,daily:ui[card.interval??'daily'],privacy:ui.settings,heatmap:ui.heatmap}[view];
  const symbol={top:'message',channels:'hash',voice:'mic',help:'list',daily:'chart',privacy:'account',language:'list',timezone:'date',heatmap:'bars'}[view];
  const color=view==='voice'?blue:sea;
  const tagX=brand(26,34)+16;
  c.font=font(17,true);
  box(tagX,17,Math.ceil(c.measureText(title).width)+50,34,'#303135',9);
  drawIcon(c,symbol,tagX+10,24,20,color);
  centeredText(title,tagX+37,34,17,white);
  if(card.direct)label(card.guildName,974,34,17,dim,true,'right',475);
  if(span){
    label(span,974,34,17,dim,true,'right');
    drawIcon(c,'date',946-c.measureText(span).width,24,20,blue);
  }
  if(view==='timezone'){
    panel(24,70,952,126);
    drawIcon(c,'date',48,108,44,blue);
    label(card.error?ui[card.error]:ui.serverZone+'  '+card.zone,116,110,23,white,true);
    const hint=card.error==='invalidZone'?ui.zoneHint:card.error?ui.serverZone+'  '+card.zone:ui.sharedZone;
    label(hint,116,156,17,dim);
  }else if(view==='language'){
    panel(24,70,952,126);
    drawIcon(c,'list',48,108,44,sea);
    label(card.invalid?ui.invalid:ui.languageStatus,116,111,24,white,true);
    label(ui.languageHint,116,156,18,dim);
  }else if(view==='privacy'){
    panel(24,70,952,126);
    drawIcon(c,'people',48,108,44,dim);
    label(card.blocked?ui.private:card.hidden?ui.hidden:ui.public,116,111,24,white,true);
    label(card.blocked?ui.ownerOnly:card.stopped?ui.stopped:ui.collecting,116,156,18,dim);
  }else if(view==='heatmap'){
    heatmap(card,{box,label,panel});
  }else if(view==='daily') {
    portrait(60,112,32,32);
    label(name,110,98,24,white,true,'left',340);
    label((uid?ui.personal:ui.server)+'  ·  '+ui.period(days),110,132,16,dim);
    for(const [x,type,key,value,tint] of [[470,'message',ui.posts,num(totals.msgs)+ui.count,sea],
        [705,'mic',uid?ui.voiceTime:ui.combinedTime,time(totals.ms),blue]]){
      panel(x,70,x===470?221:271,90);
      drawIcon(c,type,x+16,84,21,tint);
      label(key,x+46,94,16,dim,true);
      label(value,x+16,130,25,white,true,'left',x===470?190:238);
    }
    panel(24,176,952,390);
    chart(48,194,904,352,true);
  }else if(view==='help'){
    label(ui.commandVisibility,974,34,15,dim,false,'right',620);
    const groups=[
      ['server',ui.stats,sea,[['stats',ui.overview],['stats me',ui.myActivity],['stats'+ui.mention,ui.theirActivity]]],
      ['chart',ui.charts,sea,[['stats daily',ui.serverDaily],['stats me daily',ui.myDaily],['stats heatmap',ui.byHour]]],
      ['bars',ui.rankings,sea,[['stats top',ui.posts],['stats voice',ui.voiceTime],['stats channels',ui.channelRank]]],
      ['list',ui.tools,blue,[['lang',ui.language],[ui.en?'lang ja':'lang en',ui.switchLang],['about',ui.botInfo],['about privacy',ui.policy]]],
      ['account',ui.privacy,blue,[['privacy',ui.check],['hidden',ui.hide],['optout',ui.optout],['optin',ui.optin]],ui.dmNote],
      ['date',ui.timezone,blue,[['tz',ui.check],['tz set',ui.guildMenu],['tz reset',ui.resetGuild]]]
    ];
    groups.forEach(([type,heading,tint,rows,note],i)=>{
      const x=24+i%2*483,y=70+Math.floor(i/2)*218;
      panel(x,y,469,204);
      drawIcon(c,type,x+18,y+16,23,tint);
      label(heading,x+51,y+27,19,white,true);
      if(note)label(note,x+451,y+27,15,dim,false,'right',211);
      rows.forEach(([cmd,desc],j)=>{
        const step=rows.length===4?36:48;
        const cy=y+53+(j+0.5)*step;
        box(x+18,cy-step/2,433,1,stroke);
        label('fs!'+cmd,x+18,cy,17,tint,true,'left',224);
        label(desc,x+250,cy,16,dim,false,'left',207);
      });
    });
    drawIcon(c,'date',31,730,21,blue);
    label(ui.daysHint,63,740,17,dim);
    label(ui.example,966,740,17,white,true,'right');
  }else{
    const voice=view==='voice', val=row=>voice?row.ms:row.msgs;
    drawIcon(c,'server',29,82,22,dim);
    label(card.server,63,93,21,white,true,'left',660);
    label(ui.period(days),971,93,17,dim,true,'right');
    panel(24,125,952,height-149);
    const showMoves=card.rows.some(r=>r.move!=null);
    const nameX=showMoves?177:106;
    label(ui.rank,45,154,16,dim,true);
    if(showMoves)label(ui.change,102,154,16,dim,true);
    label(view==='channels'?ui.channel:ui.member,nameX,154,16,dim,true);
    label(voice?ui.voiceTime:ui.posts,953,154,16,dim,true,'right');
    box(44,178,910,1,stroke);
    if(!card.rows.length)label(ui.empty,500,207,18,dim,false,'center');
    let rank=0;
    card.rows.forEach((row,i)=>{
      const y=208+i*56;
      if(!i || val(row)!==val(card.rows[i-1])) rank=i+1;
      if(i)box(44,y-28,910,1,stroke);
      label(rank,62,y,21,['#ffd685','#c8d9eb','#f3b18d'][rank-1]||dim,true,'center');
      if(showMoves)label(movement(row.move,ui),125,y,16,dim,true,'center',68);
      if(view!=='channels') portrait(nameX+18,y,18,18,row);
      const textX=nameX+(view==='channels'?0:48);
      label(view==='channels'?'#  '+row.name:(row.name||row.id),textX,y,19,white,true,'left',462-textX);
      box(482,y-5,269,10,stroke,4);
      box(482,y-5,Math.max(3,269*val(row)/val(card.rows[0])),10,color,4);
      label(voice?time(row.ms):num(row.msgs)+ui.count,953,y,19,color,true,'right',185);
    });
  }
  return finishCard();
}


function dashboard(card,{c,box,label,dot,brand,centeredText,portrait,name,span,panel}) {
  const ui=locale(card.lang), {time}=ui;
  const {uid,totals:t,points,days,previous,leaders,channels}=card;
  const palette=[sea,blue,'#b5a5d4','#d8b282','#ca96a6','#838994'];
  const grad=(y,h,a,b)=>{
    const g=c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,a);g.addColorStop(1,b);return g;
  };
  function icon(type,x,y,size,color=sea){
    drawIcon(c,type,x,y,size,color);
  }
  function heading(type,x,y,title,caption=''){
    icon(type,x+21,y+17,24,type==='bars'?blue:type==='list'?dim:sea);
    label(title,x+56,y+29,20,white,true);
    if(caption)label(caption,x+61+c.measureText(title).width,y+30,15,dim);
  }
  box(0,0,1440,810,background);
  const tagX=brand(31,29)+17;
  const title=uid?ui.personal:ui.server;
  c.font=font(16,true);
  const tagWidth=Math.ceil(c.measureText(title).width)+48;
  box(tagX,14,tagWidth,30,'#303135',8);
  if(uid){
    c.save();
    c.translate(tagX+19,29);
    c.strokeStyle=dim;c.lineWidth=1.6;c.lineCap='round';
    c.beginPath();c.arc(0,-3.6,3.1,0,Math.PI*2);c.stroke();
    c.beginPath();c.moveTo(-6,6.5);c.bezierCurveTo(-6,0,6,0,6,6.5);c.stroke();
    c.restore();
  }else icon('server',tagX+10,20,18,dim);
  centeredText(title,tagX+35,29,16,dim);
  if(uid)centeredText(ui.streak(card.streak,RETENTION_DAYS),tagX+tagWidth+18,29,17,white);
  portrait(69,93,38,38);
  label(name,125,74,33,white,true,'left',565);
  if(uid && card.username && card.username!==name){
    const x=142+Math.min(c.measureText(name).width,565);
    label('@'+card.username,x,78,19,'#b8bcc3',false,'left',1010-x);
  }
  const joined=Date.parse(card.joined);
  const created=card.created?.replaceAll('-','/');
  const details=uid ? [
    ['server','',card.server,210,dim],
    ['pulse',ui.active,ui.days(t.days),ui.en?194:154,sea],
    ['account',ui.created,created,288,dim],
    ['join',ui.joined,Number.isFinite(joined) && dateOf(localDay(joined,card.zone)).replaceAll('-','/'),272,dim]
  ] : [
    ['join',ui.joins,num(t.joins||0)+ui.people,168,sea],
    ['leave',ui.leaves,num(t.leaves||0)+ui.people,168,'#e6a5a5'],
    ['date',ui.serverCreated,created,272,dim],
    ['mic',ui.topVoice,card.voiceChannel?.name,280,blue]
  ];
  let cursor=126;
  for(const [type,key,value,limit,color] of details){
    if(!value)continue;
    c.font=font(16);
    const offset=36+(key?Math.ceil(c.measureText(key).width)+8:0);
    c.font=font(16,true);
    const width=Math.min(limit,offset+Math.ceil(c.measureText(value).width)+14);
    box(cursor,100,width,33,stroke,16.5);
    box(cursor+1,101,width-2,31,'#292a2d',15.5);
    icon(type,cursor+11,108,17,color);
    if(key)label(key,cursor+36,116.5,16,dim);
    label(value,cursor+offset,116.5,16,white,true,'left',width-offset-12);
    cursor+=width+9;
  }
  const start=dateOf(card.end-days+1), finish=dateOf(card.end);
  const range=days===1?finish:start+' – '+finish.slice(start.slice(0,4)===finish.slice(0,4)?5:0);
  const dateLabel=range.replaceAll('-','/');
  label(dateLabel,1405,75,23,white,true,'right');
  icon('date',1405-c.measureText(dateLabel).width-34,63,23,blue);
  label(ui.period(days)+'  ·  '+zoneLabel(card.zone),1405,116,card.zone&&card.zone.length>15?14:17,dim,false,'right',350);
  const change=(key,otherwise)=>{
    if(!previous?.[key])return otherwise;
    const v=(t[key]/previous[key]-1)*100;
    return ui.delta+(v>0?'+':'')+v.toFixed(1)+'%';
  };
  const metrics=uid?[
    ['message',ui.sent,num(t.msgs),t.msgs?ui.serverRank+num(card.postsRank)+ui.place:ui.noPosts],
    ['hash',ui.used,num(t.channels)],
    ['mic',ui.voiceTime,time(t.ms),t.ms?ui.serverRank+num(card.voiceRank)+ui.place:ui.noVoice],
    ['calls',ui.calls,num(card.calls)+ui.times],
    ['screen',ui.sharing,time(card.sharing)]
  ]:[
    ['people',ui.members,card.memberCount==null?'—':num(card.memberCount)],
    ['message',ui.messages,num(t.msgs),change('msgs',ui.writers+num(t.writers)+ui.people)],
    ['mic',ui.combinedTime,time(t.ms),change('ms',ui.speakers+num(t.speakers)+ui.people)],
    ['pulse',ui.activeMembers,num(t.active)]
  ];
  const width=1404/metrics.length-12;
  metrics.forEach(([type,key,value,detail],i)=>{
    const x=24+i*(width+12);
    panel(x,149,width,116);
    const accent=type==='message'?sea:['mic','screen','calls'].includes(type)?blue:dim;
    icon(type,x+18,187,38,accent);
    label(key,x+72,detail?174:188,17,dim,true,'left',width-78);
    label(value,x+71,detail?208:225,value.length>8?23:29,white,true,'left',width-80);
    const delta=uid && (i===0||i===2) ? change(i===0?'msgs':'ms','') : '';
    if(delta){
      const rankWidth=ui.en?90:115;
      label(detail,x+15,242,16,dim,true,'left',rankWidth);
      label(delta,x+width-13,242,16,delta.includes(' -')?'#ffb6b6':sea,true,'right',width-rankWidth-32);
    }else if(detail) label(detail,x+72,242,17,detail.includes(' -')?'#ffb6b6':dim,true,'left',width-80);
  });
  function graph(x,y,w,h,voice){
    panel(x,y,w,h);
    const unit=voice && Math.max(...points.map(p=>p.ms))>=3600000?3600000:60000;
    const unitName=ui.unit(voice,unit);
    heading(voice?'bars':'chart',x,y,voice?(uid?ui.voiceTrend:ui.combinedTrend):ui.messageTrend,
      ui.interval[card.interval??'daily']+(ui.en && !voice?'':(ui.en?' · ':'・')+unitName));
    const vals=points.map(p=>voice?p.ms/unit:p.msgs);
    const max=Math.max(...vals);
    const rough=Math.max(voice ? 0.25:1,max/4);
    const factor=10**Math.floor(Math.log10(rough));
    const step=[1,1.5,2,2.5,3,4,5,6,8,10].map(v=>v*factor)
      .find(v=>v>=rough && (voice||Number.isInteger(v)));
    const l=x+77,r=x+w-(card.interval==='monthly'?46:31),b=y+h-39,top=y+66;
    const dx=(r-l)/(voice?vals.length:Math.max(1,vals.length-1));
    const X=i=>vals.length===1?(l+r)/2:l+dx*(i+(voice ? 0.5:0));
    const Y=v=>b-(b-top)*v/(4*step);
    for(let i=0;i<=4;i++){
      const yy=Y(i*step);
      box(l,yy,r-l,1,stroke);
      label(num(i*step),l-11,yy,16,dim,true,'right',61);
    }
    for(const j of ticks(vals.length,6)){
      label(tickLabel(card,j),X(j),b+21,16,dim,true,'center');
    }
    if(!max){
      label(ui.empty,(l+r)/2,(top+b)/2,17,dim,false,'center');
    }else if(voice){
      const bw=Math.min(44,dx*.68);
      vals.forEach((v,i)=>{
        if(!v){
          if(dx>=14)label('0',X(i),b-10,14,'#bbc9df',true,'center');
          else dot(X(i),b-3,2,'#bbc9df');
          return;
        }
        const height=Math.max(2,b-Y(v));
        box(X(i)-bw/2,b-height,bw,height,blue,[3,3,0,0]);
      });
    }else{
      c.beginPath();vals.forEach((v,i)=>c.lineTo(X(i),Y(v)));
      c.strokeStyle=sea;c.lineWidth=3;c.lineJoin='round';c.stroke();
      c.lineTo(X(vals.length-1),b);c.lineTo(X(0),b);c.closePath();
      c.fillStyle=grad(top,b-top,sea+'28',sea+'03');c.fill();
      if(vals.length<=45) vals.forEach((v,i)=>dot(X(i),Y(v),4,sea));
    }
  }
  graph(24,279,778,260,false);
  panel(816,279,600,260);
  heading('ring',816,279,ui.shares);
  const slices=channels.map(ch=>[ch.name,ch.msgs]);
  const rest=t.msgs-channels.reduce((n,ch)=>n+ch.msgs,0);
  if(rest>0)slices.push([ui.other,rest]);
  let angle=-Math.PI/2;
  function arc(start,end,color){
    c.beginPath();c.arc(975,431,78,start,end);c.strokeStyle=color;c.lineWidth=32;c.stroke();
  }
  arc(0,Math.PI*2,stroke);
  label(num(t.msgs),975,422,26,white,true,'center',115);
  label(ui.message,975,451,14,dim,false,'center');
  if(!slices.length)label(ui.noPosts,1110,431,17,dim);
  slices.forEach(([key,value],i)=>{
    const f=value/t.msgs, yy=431+(i-(slices.length-1)/2)*31;
    const next=angle+2*Math.PI*f;
    arc(angle,next,palette[i]);angle=next;
    dot(1114,yy,7,palette[i]);
    label(key,1133,yy,16,white,false,'left',172);
    label((100*f).toFixed(1)+'%',1390,yy,16,white,true,'right');
  });
  panel(24,553,600,234);
  if(uid){
    heading('list',24,553,ui.periods);
    label(ui.posts,347,582,16,sea,true,'right');
    label(ui.voiceTime,600,582,16,blue,true,'right');
    card.periods.forEach(({n,msgs,ms},i)=>{
      const yy=618+i*30;
      box(46,yy-15,555,1,stroke);
      label(n===1?ui.today:ui.period(n),48,yy,16,dim);
      label(num(msgs)+ui.count,347,yy,17,white,true,'right');
      label(time(ms),600,yy,17,white,true,'right');
    });
    box(46,698,555,1,stroke);
    [channels[0],card.voiceChannel].forEach((row,i)=>{
      const yy=723+i*36, color=i?blue:sea;
      icon(i?'mic':'hash',47,yy-10,20,color);
      label(i?ui.topVoice:ui.topPosts,79,yy,16,color,true);
      label(row?.name || ui.noData,180,yy,16,white,true,'left',242);
      if(row)label(i?time(row.ms):num(row.msgs)+ui.count,600,yy,16,white,true,'right',170);
    });
  }else{
    box(324,571,1,196,stroke);
    [leaders,card.voiceLeaders].forEach((rows,i)=>{
      const x=44+i*294, metric=i?'ms':'msgs';
      icon(i?'mic':'message',x,571,21,i?blue:sea);
      label(i?ui.voiceTop:ui.postsTop,x+30,582,17,white,true);
      if(rows.length>=2){
        const gap=rows[0][metric]-rows[1][metric];
        const diff=gap===0?ui.tie:ui.gap+(i?time(gap):num(gap)+ui.count);
        label(diff,x+265,582,15,dim,true,'right',139);
      }
      if(!rows.length)label(ui.noData,x+126,685,16,dim,false,'center');
      let rank=0;
      rows.forEach((row,j)=>{
        if(!j||row[metric]!==rows[j-1][metric])rank=j+1;
        const yy=618+j*35;
        const color=i?blue:sea;
        box(x+27,yy+13,238,3,stroke,1);
        box(x+27,yy+13,Math.max(2,238*row[metric]/rows[0][metric]),3,color,1);
        label(movement(row.move,ui),x+20,yy,14,dim,true,'left',36);
        label(rank,x,yy,16,['#ffd685','#c8d9eb','#f3b18d'][rank-1]||dim,true);
        const value=i?time(row.ms):num(row.msgs)+ui.count;
        label(value,x+265,yy,15,i?blue:sea,true,'right',125);
        const valueWidth=Math.min(125,c.measureText(value).width);
        const avatarX=x+(row.move==null?34:72);
        portrait(avatarX,yy,11,11,row);
        label(row.name||row.id,avatarX+17,yy,16,white,true,'left',x+240-avatarX-valueWidth);
      });
    });
  }
  graph(638,553,778,234,true);
}

function heatmap(card,{box,label,panel}){
  const ui=locale(card.lang), {time,weekdays}=ui;
  label(card.server,32,86,20,white,true,'left',700);
  label(ui.period(card.days),965,86,17,dim,true,'right');
  const cells=new Map(card.cells.map(r=>[24*r.weekday+r.hour,r]));
  ['msgs','ms'].forEach((key,index)=>{
    const y=126+index*304;
    panel(24,y-15,952,294);
    const max=Math.max(0,...card.cells.map(r=>r[key]));
    const peak=card.cells.find(r=>r[key]===max);

    const color=index?blue:sea;
    label(index?ui.combinedTime:ui.posts,42,y+12,21,color,true);
    const detail=max ? ui.peak(peak)+(index?time(max):num(max)+ui.count) : ui.noData;
    label(detail,954,y+12,18,white,true,'right');
    for(let d=0;d<7;d++){
      const yy=y+64+29*d;
      label(weekdays[d],ui.en?32:40,yy+13,ui.en?15:17,white,true);
      for(let h=0;h<24;h++){
        const x=76+h*37;
        if(d===0)label(h,x+16,y+48,16,dim,true,'center');
        const value=cells.get(24*d+h)?.[key]||0;
        box(x,yy,33,26,'#303134',4);
        if(value){
          const opacity=Math.round(48+207*Math.sqrt(value/max)).toString(16);
          box(x,yy,33,26,color+opacity,4);
        }
      }
    }
  });
  label(ui.heatHint,32,734,17,dim);
}
